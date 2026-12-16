// Templates: picking a kind on a new event fills in what that kind usually needs. Pure, so the form and tests use it.
import type { SecretaryEventKind } from "@prisma/client";
import { emptySecEvent, type SecEventFormInput } from "./form";

/** The fields a template may fill in. */
export const TEMPLATE_FIELDS = ["coffee", "food", "drinks", "drinksBy", "budgetKr", "posters", "helperSetupAt", "helperCleanup", "audience"] as const;
type TemplateField = (typeof TEMPLATE_FIELDS)[number];
export type KindDefaults = Partial<Pick<SecEventFormInput, TemplateField>>;

/** Half an hour before the start ("HH:MM"), or "" while the start time isn't known. */
function setupBefore(startTime: string): string {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(startTime);
  if (!m) return "";
  const minutes = (Number(m[1]) * 60 + Number(m[2]) - 30 + 24 * 60) % (24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** What a kind usually needs. `startTime` ("HH:MM" or "") places the helper's set-up half an hour before. */
export function kindDefaults(kind: SecretaryEventKind | null, startTime = ""): KindDefaults {
  const setup = setupBefore(startTime);
  switch (kind) {
    case "PHD_FORSVAR":
      return { coffee: true, budgetKr: 1500, posters: 8, helperSetupAt: setup, helperCleanup: true, audience: "ALLE" };
    case "RECEPTION":
      return { drinks: ["VIN", "VAND"], drinksBy: "SEKRETARIAT", helperSetupAt: setup };
    case "FORELAESNING":
      return { audience: "ALLE" };
    case "KONFERENCE":
      return { coffee: true, food: ["RUNDSTYKKER", "FRUGT"], helperSetupAt: setup, helperCleanup: true };
    case "SEMINAR":
      return { coffee: true, audience: "INVITEREDE" };
    case "FEST":
      return { drinks: ["OEL", "VAND"], helperSetupAt: setup, helperCleanup: true, audience: "INVITEREDE" };
    case "ANDET":
    case null:
      return {};
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * A new kind picked on a new event: each template field that still holds the old kind's default (empty, where
 * the old kind had none) gets the new kind's default. What the secretary changed herself stays — also a cleared one.
 */
export function switchKind(form: SecEventFormInput, to: SecretaryEventKind): SecEventFormInput {
  const before = kindDefaults(form.kind, form.startTime);
  const after = kindDefaults(to, form.startTime);
  const next: SecEventFormInput = { ...form, kind: to };
  for (const key of TEMPLATE_FIELDS) {
    // Empty only counts as untouched where the old kind left the field empty: a default she cleared stays cleared.
    const untouched = same(form[key], before[key] ?? emptySecEvent[key]);
    if (untouched) (next as Record<TemplateField, unknown>)[key] = after[key] ?? emptySecEvent[key];
  }
  return next;
}

/** The start time changed on a new event: a helper set-up time the template placed moves along with it. */
export function withStartTime(form: SecEventFormInput, startTime: string): SecEventFormInput {
  const placed = kindDefaults(form.kind, form.startTime).helperSetupAt;
  const moved = kindDefaults(form.kind, startTime).helperSetupAt;
  const follows = placed !== undefined && moved !== undefined && form.helperSetupAt === placed;
  return { ...form, startTime, ...(follows && { helperSetupAt: moved }) };
}
