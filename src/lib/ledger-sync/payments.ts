import { createHash, randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db } from '@/lib/db';
import { BridgeError } from './auth';
import { paySupplier } from './supplier-payments';

export const collectionSchema = z.object({
  requestId: z.string().uuid(),
  externalId: z.string().uuid(),
  amount: z.number().finite().positive().max(1e10).refine(n => Math.abs(n * 100 - Math.round(n * 100)) < 0.0001, 'Use at most two decimal places'),
  method: z.enum(['Cash', 'UPI', 'Bank Transfer', 'Cheque']),
}).strict();

// Separate collection command: never interpret a changed sale payload as a payment.
export async function collectPayment(raw: unknown, ownerId: string, employeeId: string) {
  if (process.env.LEDGER_FINANCIAL_POSTING_ENABLED !== 'true') throw new BridgeError('Financial posting disabled', 503);
  const input = collectionSchema.parse(raw);
  const number = 'GG-PAY-' + input.requestId;
  const fingerprint = createHash('sha256').update(JSON.stringify({ ownerId, ...input })).digest('hex');
  const event = await db.ledgerEvent.findUnique({ where: { externalId: input.externalId } });
  if(event?.ownerId===ownerId&&event.linkedPurchaseId)return paySupplier(input,ownerId,employeeId,event.linkedPurchaseId);
  if (!event || event.ownerId !== ownerId || !event.linkedOrderId) throw new BridgeError('Linked sale not found', 404);
  const order = await db.order.findUnique({ where: { id: event.linkedOrderId }, include: { customer: true } });
  const employee = await db.employee.findUnique({ where: { id: employeeId } });
  const identity = await db.ledgerMapping.findUnique({ where: { kind_externalKey: { kind: 'identity', externalKey: ownerId } } });
  if (!identity?.active || identity.targetId !== employeeId || !employee?.active || employee.status !== 'Active' || !order?.customer.active || order.customer.assignedSalesmanId !== employeeId || order.salesmanId !== employeeId)
    throw new BridgeError('Sale is not assigned to this salesperson', 403);
  const replay = async () => {
    const prior = await db.payment.findUnique({ where: { number } });
    if (!prior) return null;
    if (prior.reference !== fingerprint) throw new BridgeError('Payment request ID reused with different content', 409);
    return { paymentId: prior.id, replay: true };
  };
  const prior = await replay(); if (prior) return prior;
  const id = randomUUID();
  try {
    const rows = await db.$queryRaw<{ paymentId: string }[]>(Prisma.sql`
      WITH locked AS MATERIALIZED (
        SELECT i.id, i."orderId", i.amount, i."paidAmount" FROM "Invoice" i
        JOIN "Order" o ON o.id=i."orderId"
        JOIN "Customer" c ON c.id=o."customerId"
        JOIN "Employee" emp ON emp.id=o."salesmanId"
        JOIN "LedgerMapping" m ON m.kind='identity' AND m."externalKey"=${ownerId} AND m."targetId"=emp.id AND m.active=true
        JOIN "LedgerEvent" ev ON ev."externalId"=${input.externalId} AND ev."linkedOrderId"=o.id AND ev."ownerId"=${ownerId}
        WHERE o.id=${order.id} AND o."salesmanId"=${employeeId} AND c."assignedSalesmanId"=${employeeId}
        AND c.active=true AND emp.active=true AND emp.status='Active' AND o.status='Confirmed'
        FOR UPDATE OF i,o,c,emp,m,ev
      ), eligible AS (
        SELECT * FROM locked WHERE round((amount-"paidAmount")::numeric,2)>=${input.amount}
        AND NOT EXISTS(SELECT 1 FROM "Payment" WHERE number=${number})
      ), invoice_update AS (
        UPDATE "Invoice" i SET "paidAmount"=round((i."paidAmount"+${input.amount})::numeric,2)::double precision,
        status=CASE WHEN round((i."paidAmount"+${input.amount})::numeric,2)>=round(i.amount::numeric,2) THEN 'Paid' ELSE 'Partial' END,
        "updatedAt"=NOW() FROM eligible e WHERE i.id=e.id RETURNING i.id,i.status,i."orderId"
      ), payment_insert AS (
        INSERT INTO "Payment"(id,number,"invoiceId",amount,method,reference,notes,date,"createdAt")
        SELECT ${id},${number},id,${input.amount},${input.method},${fingerprint},'Golden Grain later collection',NOW(),NOW()
        FROM invoice_update RETURNING id
      ), order_update AS (
        UPDATE "Order" o SET "paymentStatus"=i.status,"updatedAt"=NOW() FROM invoice_update i
        WHERE o.id=i."orderId" AND EXISTS(SELECT 1 FROM payment_insert) RETURNING o.id
      ) SELECT id AS "paymentId" FROM payment_insert WHERE EXISTS(SELECT 1 FROM order_update)
    `);
    if (rows.length) return { ...rows[0], replay: false };
  } catch (error) {
    const winner = await replay(); if (winner) return winner;
    throw error;
  }
  const winner = await replay(); if (winner) return winner;
  throw new BridgeError('Outstanding balance, assignment or sale status changed; no payment recorded', 409);
}
