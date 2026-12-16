"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import { homePath } from "@/lib/areas";
import { audit } from "@/lib/audit";
import { DEMO_DISABLED_MESSAGE, devAutoLogin, isDemo } from "@/lib/demo";
import { db } from "@/lib/db";
import { DEMO_USERS } from "@/lib/demo-users";
import { hashPassword } from "@/lib/password";
import { resetAllowed, signupAllowed } from "@/lib/rate-limit";
import { hashToken } from "@/lib/tokens";
import { resetPasswordSchema, signupSchema } from "@/lib/validation/user";

export type FormState = {
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  values?: Record<string, string>;
};

// Echo back non-secret values so the form keeps them after an error.
function keep(formData: FormData, keys: string[]): Record<string, string> {
  return Object.fromEntries(keys.map((k) => [k, String(formData.get(k) ?? "")]));
}

/** Only same-site relative paths, e.g. "/profil" — never "//evil.com". */
function safeNext(value: FormDataEntryValue | null): string {
  const v = typeof value === "string" ? value : "";
  return /^\/(?![/\\])[\w\-/%.?=&]{0,300}$/.test(v) ? v : "/";
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = keep(formData, ["email"]);
  try {
    await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirectTo: safeNext(formData.get("next")),
    });
  } catch (e) {
    if (e instanceof CredentialsSignin && e.code === "rate_limited") {
      return { error: "For mange forsøg. Vent 15 minutter og prøv igen.", values };
    }
    if (e instanceof AuthError) {
      return { error: "Forkert e-mail eller adgangskode.", values };
    }
    throw e; // redirect on success
  }
  return {};
}

export async function signupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = keep(formData, ["firstName", "lastName", "email", "phone"]);
  if (isDemo()) return { error: DEMO_DISABLED_MESSAGE, values };

  if (!(await signupAllowed())) {
    return { error: "For mange forsøg. Prøv igen senere.", values };
  }

  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }
  const { firstName, lastName, email, phone, password } = parsed.data;

  const taken = { error: "Kontoen kunne ikke oprettes. Har du allerede en konto, så log ind.", values };
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) return taken;

  let user: { id: string };
  try {
    user = await db.user.create({
      data: { firstName, lastName, email, phone, passwordHash: await hashPassword(password) },
      select: { id: true },
    });
  } catch (e) {
    // A double submit can race past the check above; the unique email stops the second one.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return taken;
    throw e;
  }
  await audit(user.id, "user.signup", "User", user.id);

  // First admin on a fresh install: only while there is no admin at all, and only for the
  // exact email in BOOTSTRAP_ADMIN_EMAIL (set on the server; remove it afterwards).
  const bootstrap = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  if (bootstrap && bootstrap === email && (await db.user.count({ where: { role: "ADMIN", anonymizedAt: null } })) === 0) {
    await db.user.update({ where: { id: user.id }, data: { role: "ADMIN", status: "ACTIVE" } });
    await audit(user.id, "user.bootstrap_admin", "User", user.id);
    return signInAfterSignup(email, password, "/");
  }

  // Log in straight away; the pending screen explains that approval is needed.
  return signInAfterSignup(email, password, "/afventer");
}

// Not exported: every export of a "use server" file is a public endpoint.
async function signInAfterSignup(email: string, password: string, redirectTo: string): Promise<FormState> {
  try {
    await signIn("credentials", { email, password, redirectTo });
  } catch (e) {
    // The account exists now; a rate-limited login must not look like a failed signup.
    if (e instanceof CredentialsSignin && e.code === "rate_limited") {
      return { error: "Din konto er oprettet, men der har været for mange loginforsøg. Vent 15 minutter, og log så ind." };
    }
    throw e; // redirect on success
  }
  return {};
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  if (isDemo()) return { error: DEMO_DISABLED_MESSAGE };
  if (!(await resetAllowed())) return { error: "For mange forsøg. Prøv igen senere." };

  const parsed = resetPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const { token, password } = parsed.data;

  const record = await db.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!record || record.usedAt || record.expiresAt < new Date()) {
    return { error: "Linket er ugyldigt eller udløbet. Bed din koordinator om et nyt." };
  }

  await db.$transaction([
    db.user.update({
      where: { id: record.userId },
      data: { passwordHash: await hashPassword(password), sessionVersion: { increment: 1 } },
    }),
    // Consume this token and any other outstanding ones for the user.
    db.passwordResetToken.updateMany({
      where: { userId: record.userId, usedAt: null },
      data: { usedAt: new Date() },
    }),
  ]);
  await audit(record.userId, "user.password_reset", "User", record.userId);

  redirect("/login?nulstillet=1");
}

/** Demo mode: sign in as the shared coordinator, helper or secretary account with one click. */
export async function demoLoginAction(formData: FormData) {
  if (!isDemo()) redirect("/login");
  try {
    // Dev auto-login lands the coordinator (ADMIN) on its home page; the public demo keeps "/".
    const role = formData.get("role");
    const redirectTo = devAutoLogin() && role === "coordinator" ? homePath(DEMO_USERS.coordinator.role) : "/";
    await signIn("demo", { role, redirectTo });
  } catch (e) {
    if (e instanceof AuthError) redirect("/login?demo=fejl");
    throw e; // redirect on success
  }
}

export async function logoutAction() {
  // With dev auto-login, "?skift=1" keeps the role buttons so another role can be picked.
  await signOut({ redirectTo: devAutoLogin() ? "/login?skift=1" : "/login" });
}
