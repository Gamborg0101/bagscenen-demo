// How a computer order moves along. The secretary moves her own orders; ADMIN any.
import type { OrderStatus } from "@prisma/client";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  DRAFT: "Kladde",
  SUBMITTED: "Klar til bestilling",
  ORDERED: "Bestilt",
  DELIVERED: "Leveret",
  CANCELLED: "Annulleret",
  CLOSED: "Lukket automatisk",
};

/** A status a person can move an order to; CLOSED is set only by retention. */
export type ManualStatus = Exclude<OrderStatus, "CLOSED">;

/** The button that moves an order to this status. */
export const TO_STATUS_LABEL: Record<ManualStatus, string> = {
  DRAFT: "Ret bestillingen",
  SUBMITTED: "Markér klar til bestilling",
  ORDERED: "Bestil",
  DELIVERED: "Markér som leveret",
  CANCELLED: "Annullér",
};

// Delivered, cancelled and closed are final: retention counts from then.
const NEXT: Record<OrderStatus, ManualStatus[]> = {
  DRAFT: ["SUBMITTED", "CANCELLED"],
  SUBMITTED: ["ORDERED", "DRAFT", "CANCELLED"],
  ORDERED: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
  CLOSED: [],
};

export const nextStatuses = (status: OrderStatus): ManualStatus[] => NEXT[status];
export const isClosed = (status: OrderStatus) => status === "DELIVERED" || status === "CANCELLED" || status === "CLOSED";
