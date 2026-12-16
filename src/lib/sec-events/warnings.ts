// Warnings on a secretary's event. Pure, so the form, the list and tests share them.
import { toDateInput } from "@/lib/datetime";

/** Catering needs a week's notice. */
export const CATERING_NOTICE_DAYS = 7;
export const LATE_CATERING_TEXT = "Bestil forplejning nu – under en uge til";

const dayNumber = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86_400_000;

/**
 * True when the event has catering (coffee, food, or drinks the secretariat buys) and starts today or within
 * the next six days, counted in Copenhagen dates. Past events don't warn.
 */
export function lateCatering(
  event: { startsAt: Date; coffee: boolean; food: readonly string[]; drinks: readonly string[]; drinksBy?: string | null },
  now: Date,
): boolean {
  const catering = event.coffee || event.food.length > 0 || (event.drinks.length > 0 && event.drinksBy !== "ARRANGOER");
  if (!catering) return false;
  const days = dayNumber(toDateInput(event.startsAt)) - dayNumber(toDateInput(now));
  return days >= 0 && days < CATERING_NOTICE_DAYS && event.startsAt > now;
}
