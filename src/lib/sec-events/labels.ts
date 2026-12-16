// Danish labels for the secretaries' events. Pure, for both the form and the pages.
import type { SecretaryDrinksBy, SecretaryEventAudience, SecretaryEventFunding, SecretaryEventKind } from "@prisma/client";
import { isoToDisplayDate } from "@/lib/datetime-input";
import type { SecEventFormInput } from "./form";

export const KIND_LABEL: Record<SecretaryEventKind, string> = {
  PHD_FORSVAR: "Ph.d.-forsvar",
  RECEPTION: "Reception",
  FORELAESNING: "Forelæsning",
  KONFERENCE: "Konference",
  SEMINAR: "Seminar",
  FEST: "Fest",
  ANDET: "Andet",
};

export const FUNDING_LABEL: Record<SecretaryEventFunding, string> = {
  INSTITUT: "Institut",
  AFDELING: "Afdeling",
  FORSKNINGSPROGRAM: "Forskningsprogram",
  EKSTERN: "Ekstern bevilling",
  ANDET: "Andet",
};

export const FOODS = ["RUNDSTYKKER", "KAGE", "FRUGT", "SANDWICH", "RECEPTION"] as const;
export type Food = (typeof FOODS)[number];
export const FOOD_LABEL: Record<Food, string> = {
  RUNDSTYKKER: "Rundstykker",
  KAGE: "Kage",
  FRUGT: "Frugt",
  SANDWICH: "Sandwich / smørrebrød",
  RECEPTION: "Receptionsanretning",
};

export const DRINKS = ["VIN", "BOBLER", "OEL", "VAND"] as const;
export type Drink = (typeof DRINKS)[number];
export const DRINK_LABEL: Record<Drink, string> = {
  VIN: "Vin",
  BOBLER: "Bobler",
  OEL: "Øl",
  VAND: "Vand / sodavand",
};

export const DRINKS_BY_LABEL: Record<SecretaryDrinksBy, string> = {
  ARRANGOER: "Arrangøren",
  SEKRETARIAT: "Sekretariatet",
};

export const AUDIENCE_LABEL: Record<SecretaryEventAudience, string> = {
  ALLE: "Åbent for alle",
  INVITEREDE: "Kun inviterede",
};

/** "Rundstykker, kage" — known keys only, in the label order. */
export function listText<K extends string>(labels: Record<K, string>, keys: readonly string[]): string {
  const text = (Object.keys(labels) as K[]).filter((k) => keys.includes(k)).map((k) => labels[k]).join(", ");
  return text ? text.charAt(0) + text.slice(1).toLowerCase() : "";
}

/** Field names for messages ("Feltet Titel er ændret af en anden imens"). */
export const FIELD_LABEL: Record<keyof SecEventFormInput, string> = {
  title: "Titel",
  kind: "Type",
  date: "Dato",
  startTime: "Start",
  endTime: "Slut",
  location: "Sted",
  organiserName: "Arrangørens navn",
  organiserEmail: "Arrangørens e-mail",
  organiserPhone: "Arrangørens telefon",
  guests: "Antal gæster",
  coffee: "Kaffe og te",
  coffeeAt: "Kaffe klar kl.",
  funding: "Hvem betaler",
  fundingNote: "Konto eller bevilling",
  approved: "Udgiften er godkendt",
  helperSetupAt: "Opsætning kl.",
  helperCleanup: "Hjælp til oprydning",
  food: "Mad",
  drinks: "Drikkevarer",
  drinksBy: "Hvem køber drikkevarerne",
  budgetKr: "Budget",
  signs: "Tekst til skilte",
  posters: "Plakater",
  doorsOpenUntil: "Døre åbne til",
  audience: "Hvem kan komme",
  comment: "Kommentar",
};

/** "Feltet Titel er …" / "Felterne Titel og Dato er …". */
export function conflictMessage(fields: readonly (keyof SecEventFormInput)[]): string {
  const names = fields.map((f) => FIELD_LABEL[f]);
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} og ${names.at(-1)}` : names[0];
  const one = names.length === 1;
  return `${one ? "Feltet" : "Felterne"} ${list} er ændret af en anden imens. Din værdi står stadig i ${one ? "feltet" : "felterne"}, med den gemte ved siden af – gem igen for at bruge din, eller vælg “Brug den gemte”.`;
}

/** A field's value as the form shows it ("Lokale D", "Ja", "01/03/2027"), or null when empty. For "Gemt nu: …". */
export function formatFieldValue<K extends keyof SecEventFormInput>(key: K, value: SecEventFormInput[K]): string | null {
  if (value === null || value === "" || (Array.isArray(value) && value.length === 0)) return null;
  switch (key) {
    case "kind":
      return KIND_LABEL[value as SecretaryEventKind];
    case "funding":
      return FUNDING_LABEL[value as SecretaryEventFunding];
    case "drinksBy":
      return DRINKS_BY_LABEL[value as SecretaryDrinksBy];
    case "audience":
      return AUDIENCE_LABEL[value as SecretaryEventAudience];
    case "food":
      return listText(FOOD_LABEL, value as string[]);
    case "drinks":
      return listText(DRINK_LABEL, value as string[]);
    case "date":
      return isoToDisplayDate(value as string);
    case "coffee":
    case "approved":
    case "helperCleanup":
      return value ? "Ja" : "Nej";
    default:
      return String(value);
  }
}
