// Two secretaries editing the same event: field by field, a change only one of them made wins; the same field
// changed differently by both is a conflict. Pure, so the save action and the form use the same rule.
import type { SecEventFormInput } from "./form";

/** Lists are sets (food, drinks): the order they were picked in doesn't count. */
const canonical = (v: unknown) => (Array.isArray(v) ? [...v].map(String).sort() : v);
const same = (a: unknown, b: unknown) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

export type Merge<T> = {
  /** Every field: mine where only I changed it, the saved value otherwise (also where we both did: the conflicts). */
  merged: T;
  /** Fields both changed, to different values. */
  conflicts: (keyof T & string)[];
  /** Fields only someone else changed: their saved value is in `merged`. */
  theirs: (keyof T & string)[];
};

/**
 * `original`: the values the form was loaded with. `mine`: what the form holds now. `current`: what is saved now.
 * - I didn't change a field → the saved value (someone else's change is kept).
 * - I changed it and nobody else did, or we both made the same change → mine.
 * - We both changed it, differently → conflict (the saved value goes into `merged`, so I can see it).
 * `groups`: fields that only make sense together (date, start, end): a change to any of them is a change to the
 * group, so my new start never lands on someone else's new date. A conflict names the group's fields that differ.
 */
export function mergeFields<T extends Record<string, unknown>>(original: T, mine: T, current: T, groups: readonly (readonly (keyof T & string)[])[] = []): Merge<T> {
  const merged = { ...current };
  const conflicts: (keyof T & string)[] = [];
  const theirs: (keyof T & string)[] = [];
  const grouped = new Set(groups.flat());
  const units = [...groups, ...(Object.keys(current) as (keyof T & string)[]).filter((k) => !grouped.has(k)).map((k) => [k])];
  for (const unit of units) {
    const iChanged = unit.some((k) => !same(mine[k], original[k]));
    const theyChanged = unit.some((k) => !same(current[k], original[k]));
    if (!iChanged) {
      theirs.push(...unit.filter((k) => !same(current[k], original[k])));
      continue;
    }
    const differ = unit.filter((k) => !same(current[k], mine[k]));
    if (theyChanged && differ.length > 0) conflicts.push(...differ);
    else for (const k of unit) merged[k] = mine[k];
  }
  return { merged, conflicts, theirs };
}

/** Date, start and end are one unit. */
export const SEC_EVENT_GROUPS = [["date", "startTime", "endTime"]] as const satisfies readonly (readonly (keyof SecEventFormInput)[])[];

/** A field that only shows (and is only saved) while its parent is on. */
const HIDDEN_UNLESS: Partial<Record<keyof SecEventFormInput, (f: SecEventFormInput) => boolean>> = {
  coffeeAt: (f) => f.coffee,
  fundingNote: (f) => f.funding !== null,
  drinksBy: (f) => f.drinks.length > 0,
};

/**
 * The secretaries' events: date, start and end merge as one, and a conflict on a field that is hidden after the
 * merge (a coffee time when the coffee is off) is dropped — the parent's change clears it anyway.
 */
export function mergeSecEvent(original: SecEventFormInput, mine: SecEventFormInput, current: SecEventFormInput): Merge<SecEventFormInput> {
  const m = mergeFields(original, mine, current, SEC_EVENT_GROUPS);
  const shown = (k: keyof SecEventFormInput) => HIDDEN_UNLESS[k]?.(m.merged) ?? true;
  return { ...m, conflicts: m.conflicts.filter(shown), theirs: m.theirs.filter(shown) };
}
