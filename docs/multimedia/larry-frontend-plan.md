# Multimedia: Larry's frontend plan (Workstreams B, C, D)

Pair: Fidel (backend). This file holds the order Larry works in and the data shapes the
frontend builds against. Every shape below is a **proposal to Fidel**: once he agrees or
changes it, the agreed version goes into `openapi.yaml` and this file is updated.

## How the work runs

- Order: B-FE1 → B-FE2 → B-FE3 → B-FE4 → C-FE1 → C-FE2 → C-FE3 → C-FE4. D-FE1 waits for
  decision 2. Tests (L-FE5) are written with each task, not saved for the end.
- Each task builds against the proposed shape with an MSW mock in `src/mocks/handlers.js`,
  so the screen is finished and tested before Fidel's endpoint is deployed.
- Where the live backend does not support a shape yet, the page detects it and falls back
  safely (for example a clear "not available on the server yet" message, or the old
  separate guest-link call). Nothing breaks on the current backend.
- Requests go through `src/services/*.js` (via `api-client.js`); role checks go through
  `src/lib/permissions.js`. No role strings in pages.
- Before each push: `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test`.

## Open decisions and the default used

| Decision | Default built |
| --- | --- |
| 1. Podcast payment | Badge and approve-gate appear only when the booking carries `paymentRequired`; nothing changes until the backend sends it |
| 2. Equipment lending ships? | Not started. If yes: wire the page to Fidel's loan endpoints. If no: delete `pages/multimedia/EquipmentLendingPage.*` |
| 5. Milestones above price | Warn as the officer types, do not block; show the backend's message if it rejects |

## Proposed shapes for Fidel

### B-BE1 / B-BE2: signed contract document

```
POST /media/contracts/{id}/document            multipart/form-data
  file: binary (PDF, Word or image, max 15 MB, same rules as submission uploads)
  name: string (optional, defaults to the file name)
→ 200 MediaContract (with signedContractDocument filled in)
  Allowed while the contract is DRAFT. 409 otherwise.

GET  /media/contracts/{id}/document/file
→ 200 application/octet-stream (Content-Disposition: attachment)

MediaContract gains:
  signedContractDocument: {
    id: uuid, name: string, contentType: string|null, size: integer|null,
    uploadedAt: date-time, uploadedBy: string|null,
    downloadUrl: string   // e.g. "/media/contracts/{id}/document/file"
  } | null
  signedAt: date-time|null, signedBy: string|null      // B-BE3 audit
```

The transition to SIGNED stays `PATCH /media/contracts/{id}/status {status: "SIGNED"}`,
with the server rejecting it (422, code `SIGNED_DOCUMENT_REQUIRED`) when no document is
attached. The frontend stops sending `signed_contract_doc_id`.

### B-FE3: milestone invoices

```
MediaContract gains:
  milestoneInvoices: [{
    milestoneIndex: integer,          // position in milestonePaymentDates
    invoiceId: uuid, invoiceNumber: string,
    amount: integer, status: "WAITING_FOR_PROOF"|"WAITING_FOR_CHECK"|"PAID"|"RECEIPTED"
  }]
```

Until it exists, the page shows invoice numbers and states for finance and admin users by
reading `GET /invoices/{id}` for each id in `invoiceIds` (matched to milestones by order),
and the plain count for everyone else.

### B-BE4: over-scheduled milestones

Create and update return 422 with code `MILESTONES_EXCEED_PRICE` and a readable `detail`
if blocking is chosen; while it is a warning, the contract carries
`milestonesOverPrice: boolean`.

### C-BE2: booking conflicts

```
409 application/problem+json
{
  type, title, status: 409, detail: "The studio is already booked at that time.",
  code: "BOOKING_CONFLICT",
  conflicts: [{ kind: "BOOKING"|"TIMETABLE"|"MAINTENANCE",
                reference: string|null, title: string, startsAt, endsAt }]
}
```

Returned by `POST /bookings`, `POST /bookings/{id}/reschedule` and `POST /bookings/{id}/approve`.

### C-BE3: guests with the booking

```
POST /bookings   CreateBookingRequest gains  participantIds: uuid[]
→ 201 Booking gains participantIds: uuid[]
```

Saved in the same transaction as the booking. The frontend sends `participantIds` now; if
the response does not echo them, it falls back to `PUT /bookings/{id}/participants`, retries
once, and if that still fails offers "Retry linking guests" or "Cancel this booking".

### C-BE1: podcast payment

```
Booking gains:
  paymentRequired: boolean,
  paymentStatus: "NOT_REQUESTED"|"AWAITING_PROOF"|"PROOF_SUBMITTED"|"CONFIRMED"|"REJECTED"|"FREE",
  invoiceId: uuid|null
```

Approve returns 409 code `PAYMENT_REQUIRED` while payment is required and not confirmed.

### C-FE4: studio needs

```
CreateBookingRequest gains  equipmentNeeded: string[]   (e.g. ["MICROPHONES","CAMERAS"])
attendees keeps its meaning: total people in the studio (guests plus others), ≤ capacity
```

The page also writes these into `purposeDetail`, so they are kept before the backend
stores the new field.

### D-BE1: equipment loans (only after decision 2)

Mirror the Telecoms loan endpoints under `/operations/equipment/loans` (request, approve,
decline, issue, return), each loan linked to an `equipment_items` id with a structured
borrower, expected return, and check-out and check-in condition.

## Status at 2026-12-11

Done on branch `larrie` (not pushed): B-FE1, B-FE2, B-FE3, B-FE4, C-FE1, C-FE2, C-FE3, C-FE4,
with their tests (L-FE5), plus a fix for a stray token in `App.jsx` that stopped the build.

Next:

1. Send the proposed shapes above to Fidel and record what is agreed in `openapi.yaml`.
2. D-FE1: waits for decision 2 and Fidel's loan endpoints (D-BE1).
3. Check the new contract and podcast screens in a real browser, light and dark.
4. Tell the team: 112 tests in 5 files (including the coordinator and textile service tests)
   already fail without any of this work, so `npm run test` does not pass yet.
