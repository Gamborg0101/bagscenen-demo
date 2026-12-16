"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { DEMO_DISABLED_MESSAGE, isDemo } from "@/lib/demo";
import { requireAdmin } from "@/lib/session";

export type HeadState = {
  error?: string;
  saved?: number;
  /** What was submitted, so the form keeps it after an error (React resets the form after every action). */
  values?: { name: string; department: string; active: boolean };
};

function submitted(formData: FormData): NonNullable<HeadState["values"]> {
  return { name: String(formData.get("name") ?? ""), department: String(formData.get("department") ?? ""), active: formData.get("active") === "on" };
}

const fields = z.object({
  name: z.string().trim().min(2, "Skriv afdelingslederens navn").max(120, "Højst 120 tegn"),
  department: z
    .string()
    .trim()
    .max(200, "Højst 200 tegn")
    .transform((v) => v || null),
});

function revalidate() {
  revalidatePath("/administration/afdelingsledere");
  revalidatePath("/administration/bestillinger/ny");
}

/** ADMIN keeps the list of department heads a secretary can name as having approved a MacBook. */
export async function addDepartmentHead(_prev: HeadState, formData: FormData): Promise<HeadState> {
  const actor = await requireAdmin();
  // Demo visitors share the admin account: the list stays as seeded.
  if (isDemo()) return { error: DEMO_DISABLED_MESSAGE, values: submitted(formData) };
  const parsed = fields.safeParse({ name: formData.get("name") ?? "", department: formData.get("department") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message, values: submitted(formData) };
  const head = await db.departmentHead.create({ data: parsed.data, select: { id: true } });
  await audit(actor.id, "departmentHead.add", "DepartmentHead", head.id);
  revalidate();
  return { saved: Date.now() };
}

export async function updateDepartmentHead(_prev: HeadState, formData: FormData): Promise<HeadState> {
  const actor = await requireAdmin();
  if (isDemo()) return { error: DEMO_DISABLED_MESSAGE, values: submitted(formData) };
  const id = z.cuid().safeParse(formData.get("id"));
  const parsed = fields.safeParse({ name: formData.get("name") ?? "", department: formData.get("department") ?? "" });
  if (!id.success) return { error: "Ugyldigt input.", values: submitted(formData) };
  if (!parsed.success) return { error: parsed.error.issues[0].message, values: submitted(formData) };
  const active = formData.get("active") === "on";
  const { count } = await db.departmentHead.updateMany({ where: { id: id.data }, data: { ...parsed.data, active } });
  if (count === 0) return { error: "Afdelingslederen findes ikke længere." };
  await audit(actor.id, "departmentHead.update", "DepartmentHead", id.data);
  revalidate();
  return { saved: Date.now() };
}

/** Saved orders keep the name they were approved with (a copy), so deleting never changes an order. */
export async function deleteDepartmentHead(formData: FormData) {
  const actor = await requireAdmin();
  if (isDemo()) return;
  const parsed = z.cuid().safeParse(formData.get("id"));
  if (!parsed.success) return;
  const id = parsed.data;
  await db.departmentHead.deleteMany({ where: { id } });
  await audit(actor.id, "departmentHead.delete", "DepartmentHead", id);
  revalidate();
}
