"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { noteSchema } from "@/lib/events/response";
import { ordersFor } from "@/lib/orders/access";
import { completeAnswers, missingForReady, orderFormSchema } from "@/lib/orders/answers";
import { buildShoppingList } from "@/lib/orders/shopping-list";
import { isClosed, nextStatuses } from "@/lib/orders/status";
import { requireAdministration } from "@/lib/session";

export type SaveOrderResult = { id?: string; error?: string; issues?: { path: string; message: string }[] };

const NOT_FOUND = "Bestillingen findes ikke, eller den kan ikke længere rettes.";

/**
 * Creates or updates a draft. It may be half-answered: then it has no shopping list yet. Once the answers
 * are complete the list is worked out here from them and today's catalog; lines from the browser are never used.
 */
export async function saveOrder(orderId: string | null, input: unknown): Promise<SaveOrderResult> {
  const user = await requireAdministration();
  if (orderId !== null && !z.cuid().safeParse(orderId).success) return { error: NOT_FOUND };

  const parsed = orderFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      error: "Nogle felter skal rettes.",
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    };
  }
  const { answers: given, startDate, ...employee } = parsed.data;
  const { answers } = completeAnswers(given);
  const list = answers && buildShoppingList(answers, await db.catalogItem.findMany());
  if (list?.lines.some((l) => !l.available)) {
    return { error: "Et af produkterne på listen findes ikke i kataloget lige nu. Bed en admin om at rette kataloget." };
  }
  // The approving department head's name is copied onto the order, so it survives later changes to the list.
  let macApprovedBy: string | null = null;
  if (answers?.macApproverId) {
    const head = await db.departmentHead.findFirst({ where: { id: answers.macApproverId, active: true }, select: { name: true } });
    if (!head) return { error: "Nogle felter skal rettes.", issues: [{ path: "answers.macApproverId", message: "Afdelingslederen findes ikke længere på listen. Vælg igen." }] };
    macApprovedBy = head.name;
  }

  const data = {
    ...employee,
    startDate: startDate ? new Date(`${startDate}T00:00:00Z`) : null,
    macApprovedBy,
    answers: answers ?? given,
    derived: list ? list.derived : Prisma.DbNull,
    notes: list?.notes ?? [],
    approvals: list?.approvals ?? [],
    totalOre: list?.totalOre ?? 0,
  };
  const lines = (list?.lines ?? []).map(({ available: _a, ...l }, sortKey) => ({ ...l, sortKey })); // eslint-disable-line @typescript-eslint/no-unused-vars

  let id = orderId;
  if (id === null) {
    const created = await db.computerOrder.create({ data: { ...data, createdById: user.id, lines: { create: lines } }, select: { id: true } });
    id = created.id;
    await audit(user.id, "order.create", "ComputerOrder", id);
  } else {
    const where = { id, status: "DRAFT" as const, anonymizedAt: null, ...ordersFor(user) };
    const saved = await db.$transaction(async (tx) => {
      const { count } = await tx.computerOrder.updateMany({ where, data });
      if (count === 0) return false;
      await tx.computerOrderLine.deleteMany({ where: { orderId: id! } });
      await tx.computerOrderLine.createMany({ data: lines.map((l) => ({ ...l, orderId: id! })) });
      return true;
    });
    if (!saved) return { error: NOT_FOUND };
    await audit(user.id, "order.update", "ComputerOrder", id);
  }

  revalidatePath("/administration/bestillinger");
  revalidatePath(`/administration/bestillinger/${id}`);
  return { id };
}

const statusSchema = z.object({
  orderId: z.cuid(),
  status: z.enum(["DRAFT", "SUBMITTED", "ORDERED", "DELIVERED", "CANCELLED"]),
  // Set by the edit page's "Fortryd": that page is gone once the order isn't a draft.
  then: z.enum(["order"]).optional(),
});

export async function setOrderStatus(formData: FormData) {
  const user = await requireAdministration();
  const parsed = statusSchema.safeParse({
    orderId: formData.get("orderId"),
    status: formData.get("status"),
    then: formData.get("then") ?? undefined,
  });
  if (!parsed.success) return;
  const { orderId, status, then } = parsed.data;

  const where = { id: orderId, anonymizedAt: null, ...ordersFor(user) };
  const order = await db.computerOrder.findFirst({
    where,
    select: { status: true, employeeId: true, department: true, startDate: true, derived: true },
  });
  if (!order || !nextStatuses(order.status).includes(status)) return;
  // A half-answered draft can't be ready to order (the page doesn't offer it either).
  if (status === "SUBMITTED" && missingForReady(order).length > 0) return;

  // Only from the status the page showed, so two quick clicks can't skip a step. Readiness is in the
  // same query, so a draft emptied in another tab meanwhile isn't marked ready.
  const ready = { employeeId: { not: null }, department: { not: null }, startDate: { not: null }, derived: { not: Prisma.DbNull } };
  const { count } = await db.computerOrder.updateMany({
    where: { ...where, status: order.status, ...(status === "SUBMITTED" && ready) },
    data: { status, closedAt: isClosed(status) ? new Date() : null },
  });
  if (count === 0) return;
  await audit(user.id, `order.status.${status.toLowerCase()}`, "ComputerOrder", orderId);
  revalidatePath("/administration/bestillinger");
  revalidatePath(`/administration/bestillinger/${orderId}`);
  // "Ret bestillingen" means: open it for editing (the page says it is a draft again, and offers the way back).
  if (status === "DRAFT") redirect(`/administration/bestillinger/${orderId}/rediger?fra=klar`);
  if (then === "order") redirect(`/administration/bestillinger/${orderId}`);
}

export type NoteResult = { error?: string };

/** A note on an order, like the notes on an event: any secretary may write one while the order holds its details. */
export async function addOrderNote(orderId: string, body: string): Promise<NoteResult> {
  const user = await requireAdministration();
  if (!z.cuid().safeParse(orderId).success) return { error: NOT_FOUND };
  const parsed = noteSchema.safeParse(body);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const order = await db.computerOrder.findFirst({ where: { id: orderId, anonymizedAt: null, ...ordersFor(user) }, select: { id: true } });
  if (!order) return { error: NOT_FOUND };
  // A note is work on the order: it keeps a draft from being deleted as untouched.
  await db.$transaction([
    db.computerOrderNote.create({ data: { orderId, authorId: user.id, body: parsed.data } }),
    db.computerOrder.update({ where: { id: orderId }, data: { updatedAt: new Date() } }),
  ]);
  await audit(user.id, "order.note.add", "ComputerOrder", orderId);
  revalidatePath(`/administration/bestillinger/${orderId}`);
  return {};
}

/** Authors delete their own notes; ADMIN any. */
export async function deleteOrderNote(noteId: string): Promise<NoteResult> {
  const user = await requireAdministration();
  if (!z.cuid().safeParse(noteId).success) return {};
  const note = await db.computerOrderNote.findFirst({ where: { id: noteId, order: ordersFor(user) }, select: { authorId: true, orderId: true } });
  if (!note) return {};
  if (note.authorId !== user.id && user.role !== "ADMIN") return { error: "Du kan kun slette dine egne noter." };
  await db.computerOrderNote.delete({ where: { id: noteId } });
  await audit(user.id, "order.note.delete", "ComputerOrder", note.orderId);
  revalidatePath(`/administration/bestillinger/${note.orderId}`);
  return {};
}

export type BasketResult = { error?: string };

const basketSchema = z.object({ lineId: z.cuid(), checked: z.enum(["true", "false"]).transform((v) => v === "true") });

/**
 * "Lagt i kurv" on one line while the order is being placed in the webshop. Only a mark in Bagscenen: nothing
 * is sent to the shop. Saved per line, so a colleague sees how far the basket is.
 */
export async function setLineInBasket(formData: FormData): Promise<BasketResult> {
  const user = await requireAdministration();
  const parsed = basketSchema.safeParse({ lineId: formData.get("lineId"), checked: formData.get("checked") });
  if (!parsed.success) return { error: "Linjen findes ikke." };
  const { lineId, checked } = parsed.data;

  const where = { id: lineId, order: { status: "ORDERED" as const, anonymizedAt: null, ...ordersFor(user) } };
  const line = await db.computerOrderLine.findFirst({ where, select: { orderId: true } });
  if (!line) return { error: "Linjen kan kun krydses af, mens bestillingen står som bestilt." };
  await db.computerOrderLine.updateMany({ where, data: { shopCheckedAt: checked ? new Date() : null } });
  revalidatePath(`/administration/bestillinger/${line.orderId}`);
  return {};
}
