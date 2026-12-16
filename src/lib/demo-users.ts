// The three shared demo accounts (coordinator, helper, secretary). Fixed ids so the nightly reset keeps visitors' sessions valid.
export const DEMO_USERS = {
  coordinator: { id: "cdemokoordinator000000001", role: "ADMIN" },
  helper: { id: "cdemomedhjaelper000000001", role: "HELPER" },
  administration: { id: "cdemoadministrat000000001", role: "ADMINISTRATION" },
} as const;
