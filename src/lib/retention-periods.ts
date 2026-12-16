// Pure, so client code (e.g. the order form's date bounds) can use the same numbers as the nightly job.
// Retention periods — keep in sync with docs/gdpr/sletningspolitik.md and the privacy page.
export const RETENTION = {
  pendingSignupDays: 30, // signups never approved
  disabledUserDays: 365, // deactivated accounts are anonymised after this
  eventPersonalDataDays: 365, // organiser contacts, notes, reasons for own time windows, techriders and the organiser's free text on the event, after the event; on secretaries' events the organiser's contact (name, e-mail, phone), the signs' text, the comment and the account note (fundingNote), and the title is replaced by the kind's label
  openRequestGraceDays: 7, // unused booking links after they expire
  requestDays: 180, // booking requests (submitted, archived or converted into an event) after creation
  orderPersonalDataDays: 90, // the new employee's details and comments on a computer order, after it closes (delivered, cancelled or closed)
  staleOrderDays: 60, // computer orders: drafts untouched this long are deleted; open orders are closed this long after the start date
  auditLogDays: 365,
  errorDays: 90, // server errors shown to ADMIN (no personal data)
  tokenDays: 7, // used/expired reset tokens
  helperKeyDays: 365, // shop helper keys: revoked, or not used, this long
} as const;
