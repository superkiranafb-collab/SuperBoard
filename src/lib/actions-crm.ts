"use server";

import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { assertAccess } from "@/lib/permissions";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { LEAD_STATUSES } from "@/lib/workflow-constants";

function str(formData: FormData, key: string) {
  return String(formData.get(key) || "").trim();
}
function num(formData: FormData, key: string) {
  const v = Number(formData.get(key));
  return Number.isFinite(v) ? v : 0;
}

async function sessionWithAccess() {
  const session = await getSession();
  if (!session) redirect("/login");
  assertAccess(session.role, "crm");
  return session;
}

/* --------------------------------- Leads --------------------------------- */

export async function createLead(formData: FormData) {
  await sessionWithAccess();
  const followUp = str(formData, "followUpAt");
  await db.lead.create({
    data: {
      name: str(formData, "name"),
      company: str(formData, "company") || null,
      email: str(formData, "email") || null,
      phone: str(formData, "phone") || null,
      source: str(formData, "source") || "Website",
      priority: str(formData, "priority") || "Medium",
      notes: str(formData, "notes") || null,
      followUpAt: followUp ? new Date(followUp) : null,
    },
  });
  revalidatePath("/leads");
  redirect("/leads");
}

export async function updateLead(formData: FormData) {
  await sessionWithAccess();
  const id = str(formData, "id");
  const followUp = str(formData, "followUpAt");
  await db.lead.update({
    where: { id },
    data: {
      name: str(formData, "name"),
      company: str(formData, "company") || null,
      email: str(formData, "email") || null,
      phone: str(formData, "phone") || null,
      source: str(formData, "source") || "Website",
      priority: str(formData, "priority") || "Medium",
      notes: str(formData, "notes") || null,
      status: str(formData, "status") || "New",
      followUpAt: followUp ? new Date(followUp) : null,
    },
  });
  revalidatePath("/leads");
  revalidatePath(`/leads/${id}`);
  redirect(`/leads/${id}`);
}

export async function deleteLead(formData: FormData) {
  await sessionWithAccess();
  const id = str(formData, "id");
  await db.lead.delete({ where: { id } });
  revalidatePath("/leads");
  redirect("/leads");
}

/** Drag & drop status change — called directly from the kanban client. */
export async function moveLead(leadId: string, status: string) {
  await sessionWithAccess();
  if (!(LEAD_STATUSES as readonly string[]).includes(status)) {
    throw new Error(`Invalid stage: ${status}`);
  }
  await db.lead.update({ where: { id: leadId }, data: { status } });
  revalidatePath("/leads");
  revalidatePath("/leads/pipeline");
}

export async function addLeadActivity(formData: FormData) {
  await sessionWithAccess();
  const leadId = str(formData, "leadId");
  const kind = str(formData, "kind") || "Note";
  const note = str(formData, "note");
  const due = str(formData, "dueAt");
  if (!note) return;
  await db.leadActivity.create({
    data: {
      leadId,
      kind,
      note,
      dueAt: due ? new Date(due) : null,
    },
  });
  // Touch the lead so lists order it naturally
  await db.lead.update({ where: { id: leadId }, data: { updatedAt: new Date() } });
  revalidatePath(`/leads/${leadId}`);
}

export async function completeLeadActivity(formData: FormData) {
  await sessionWithAccess();
  const id = str(formData, "id");
  const activity = await db.leadActivity.findUnique({ where: { id } });
  if (!activity) return;
  await db.leadActivity.update({
    where: { id },
    data: { doneAt: activity.doneAt ? null : new Date() },
  });
  revalidatePath(`/leads/${activity.leadId}`);
}

export async function deleteLeadActivity(formData: FormData) {
  await sessionWithAccess();
  const id = str(formData, "id");
  const activity = await db.leadActivity.findUnique({ where: { id } });
  if (!activity) return;
  await db.leadActivity.delete({ where: { id } });
  revalidatePath(`/leads/${activity.leadId}`);
}

/** One-click conversion: lead → real Customer record. */
export async function convertLead(formData: FormData) {
  await sessionWithAccess();
  const id = str(formData, "id");
  const lead = await db.lead.findUnique({ where: { id } });
  if (!lead) return;

  const customer = await db.customer.create({
    data: {
      name: lead.company?.trim() ? lead.company : lead.name,
      email: lead.email,
      phone: lead.phone,
      address: null,
      city: null,
      gstin: null,
    },
  });

  await db.lead.update({
    where: { id },
    data: { status: "Won", convertedAt: new Date(), customerId: customer.id },
  });
  await db.leadActivity.create({
    data: {
      leadId: id,
      kind: "Note",
      note: `Converted to customer "${customer.name}".`,
    },
  });

  revalidatePath("/leads");
  revalidatePath("/customers");
  redirect("/customers");
}
