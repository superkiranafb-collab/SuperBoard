-- ADDITIVE upgrade after the original SuperBoard bridge setup.
-- Apply to isolated staging first. No business records are seeded.
-- A zero legacy paidAmount is NOT proof a historical supplier bill is unpaid:
-- reconcile original supplier payment evidence before linking historical bills.
BEGIN;
ALTER TABLE "LedgerEvent" ADD COLUMN "linkedPurchaseId" text;
CREATE INDEX "LedgerEvent_linkedPurchaseId_idx" ON "LedgerEvent"("linkedPurchaseId");
ALTER TABLE "PurchaseOrder" ADD COLUMN "paidAmount" double precision NOT NULL DEFAULT 0;
CREATE TABLE "PurchasePayment" (
 id text PRIMARY KEY,
 number text NOT NULL UNIQUE,
 "purchaseId" text NOT NULL REFERENCES "PurchaseOrder"(id) ON DELETE RESTRICT,
 amount double precision NOT NULL,
 method text NOT NULL,
 reference text,
 notes text,
 date timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "PurchasePayment_purchaseId_idx" ON "PurchasePayment"("purchaseId");
CREATE TABLE "LedgerPurchaseHistoryClaim"(
 "purchaseId" text PRIMARY KEY,
 "eventIds" jsonb NOT NULL,
 "reviewedBy" text NOT NULL,
 reason text NOT NULL,
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "LedgerDocumentClaim"(
 key text PRIMARY KEY,
 "eventId" text NOT NULL,
 "documentId" text NOT NULL,
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMIT;
