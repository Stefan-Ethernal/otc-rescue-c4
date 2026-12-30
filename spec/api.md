# The API

JSON over HTTP, under `/api`. What the rules mean is in `product.md`.

## In general

- **Money** is a string in major units. A request accepts up to 12 digits and up to two decimals, and more than zero
  (`"600000"`, `"600000.5"`). Every response has exactly two decimals. So has a percentage.
- **Times** are ISO 8601 in UTC.
- **An error** is `{ "code", "message", "details"? }`. The message is for a person.
- **The session** is a cookie that signing in sets. A client of the API needs to send nothing else.
- **Unknown fields** in a body and in a query are ignored.
- **Checks run in this order**: signed in (401), role (403), body and query (400), ids (404), whose case it is (403), state of
  the case (409), rules (422).
- **A case or a client of another team** is answered as if it did not exist, everywhere.
- **The test clock**: when the environment variable `TEST_CLOCK` is `1`, the header `X-As-Of` (ISO 8601 with an offset)
  sets the server's time for that request, everywhere, sessions included. Requests may carry times in any order. A value that is not such a time answers 400. Without
  `TEST_CLOCK=1` the header is ignored.

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | the body, the query or `X-As-Of` is not valid |
| 401 | `NOT_SIGNED_IN` | there is no valid session |
| 401 | `WRONG_CREDENTIALS` | the address or the password is wrong |
| 403 | `FORBIDDEN` | the role does not allow this, or a trader does not own the case |
| 403 | `OWN_CASE` | approving or rejecting a case that one owns or has ever owned, as its creator or by a handover |
| 404 | `NOT_FOUND` | the id is unknown, or belongs to another team |
| 409 | `INVALID_STATE` | the state of the case does not allow this |
| 409 | `ALREADY_APPROVED` | the same person approves a case again that is still pending |
| 409 | `ALREADY_OWNER` | the case is handed over to the person who owns it already |
| 422 | `CONSENT_EXPIRED` | the client's consent is not valid |
| 422 | `DESK_INELIGIBLE` | the desk cannot take the trade; `details.reasons` lists every reason |
| 422 | `SETTLEMENT_TOO_LARGE` | the amount of the settlement is more than what is left of the case |
| 422 | `HAS_APPROVED` | the case is handed over to somebody who has approved it |
| 422 | `IMPORT_INVALID` | the file has wrong lines; `details.errors` is a list of `{ "line", "message" }`, the header being line 1 |
| 429 | `TOO_MANY_ATTEMPTS` | too many wrong passwords |

## Routes

| Route | Who | Answer |
| --- | --- | --- |
| `POST /api/session` `{ email, password }` | anyone | 200, the user; sets the cookie. The address is taken in upper or lower case. |
| `GET /api/session` | signed in | 200, the user |
| `DELETE /api/session` | signed in | 204 |
| `GET /api/team` | trader, approver | 200, a list of `{ "id", "name", "role" }`: everybody in the own team, by name |
| `GET /api/desks` | signed in | 200, a list of the five desks as in the seed, by name |
| `GET /api/clients` | signed in | 200, a list of the clients the person may see, by name |
| `POST /api/clients/import`, body `text/csv` | administrator | 200, `{ "created", "updated" }`, the numbers of clients |
| `POST /api/eligibility` `Request` | trader, approver | 200, `Eligibility`; 422 `CONSENT_EXPIRED` when the client has no valid consent |
| `POST /api/cases` `Request` with `deskId` and `requestId` | trader, approver | 201, `Case` |
| `GET /api/cases?status=&deskId=&q=&mine=&page=&pageSize=` | signed in | 200, `{ "items", "total", "page", "pageSize" }`; the items are cases without `events` |
| `GET /api/cases/export?status=&deskId=&q=&mine=` | signed in | 200, `text/csv` |
| `GET /api/cases/{id}` | signed in | 200, `Case` |
| `POST /api/cases/{id}/approve` | approver | 200, `Case`; still `PENDING` after the first of two approvals |
| `POST /api/cases/{id}/reject` `{ reason }` | approver | 200, `Case` |
| `POST /api/cases/{id}/settle` `{ amount?, reference }` | trader, approver | 200, `Case` |
| `POST /api/cases/{id}/cancel` `{ reason? }` | trader, approver | 200, `Case`; for a case of the team that the trader does not own, 403 `FORBIDDEN` |
| `POST /api/cases/{id}/handover` `{ userId, note? }` | trader, approver | 200, `Case`. 403 `FORBIDDEN` for a trader who does not own it. 404 for a person who is not a trader or an approver of the team. 409 `INVALID_STATE` when the case is finished, 409 `ALREADY_OWNER` when the person owns it already. 422 `HAS_APPROVED` when the person has approved it. |

- `requestId` is a UUID that the caller makes once per confirmation. When the same person sends it again, nothing is
  created; the answer is 200 with the case that exists already. It says nothing about the requests of other people.
- `reason`, `reference` and `note` have 1 to 500 characters, not only spaces.
- A settlement without `amount` settles all that is left. `amount` follows the rules for money above.
- `page` starts at 1. `pageSize` is 1 to 100, 20 when it is missing. A page after the last one is empty.
- `q` is looked for anywhere in the case's id and in the client's name, in upper or lower case, with or without accents. `%`, `_` and the like have no
  special meaning.
- `mine=true` gives only the cases that the person owns; `false` is as if it were missing.
- The import takes commas or semicolons between the fields; the header line decides for the whole file.
- Of two cases with the same time, the one created later comes first.

## Shapes

```jsonc
// user
{ "id": "user-nora", "name": "Nora Lind", "email": "nora.lind@otc.example", "role": "TRADER", "teamId": "team-north" }
// role is TRADER, APPROVER or ADMIN; teamId is null for an administrator

// client
{ "id": "client-01", "name": "Alder Quay Group", "jurisdiction": "DE", "consentExpiresOn": "2028-12-31",
  "teamId": "team-north", "consentValid": true }

// Request; side is BUY or SELL, asset is BTC, ETH or USDC, currency is three capital letters
{ "clientId": "client-03", "side": "BUY", "asset": "BTC", "currency": "EUR", "amount": "600000" }

// Eligibility
{ "asOf": "2027-03-10T09:00:00.000Z",
  "eligible": [{ "deskId": "desk-quarry", "deskName": "Quarry Lane Markets", "feePct": "0.40", "feeAmount": "2400.00" }],
  "ineligible": [{ "deskId": "desk-larkspur", "deskName": "Larkspur Trading House", "reasons": ["NO_AGREEMENT"] }] }

// Case
{ "id": "case-0001", "status": "PENDING", "teamId": "team-north",
  "clientId": "client-03", "clientName": "Copperfield Assets",
  "side": "BUY", "asset": "BTC", "currency": "EUR", "amount": "600000.00",
  "deskId": "desk-quarry", "deskName": "Quarry Lane Markets", "feePct": "0.40", "feeAmount": "2400.00",
  "createdAt": "2027-03-10T09:00:00.000Z", "createdBy": { "id": "user-nora", "name": "Nora Lind" },
  "owner": { "id": "user-nora", "name": "Nora Lind" },
  "approvalsNeeded": 1, "approvals": [], "settledAmount": "0.00", "settlements": [],
  "events": [{ "type": "CREATED", "at": "2027-03-10T09:00:00.000Z",
               "by": { "id": "user-nora", "name": "Nora Lind" }, "note": null }] }
// status is PENDING, APPROVED, REJECTED, PARTIALLY_SETTLED, SETTLED or CANCELLED
// approvalsNeeded is 0, 1 or 2, by the amount alone: a case from before the rule of two approvals may be approved with fewer
// approvals and settlements come oldest first:
//   { "by": { "id": "user-nadia", "name": "Nadia Berg" }, "at": "2027-03-10T09:00:00.000Z" }
//   { "amount": "250000.00", "reference": "SET-1", "at": "2027-03-10T09:30:00.000Z", "by": { "id": "user-nora", "name": "Nora Lind" } }
// events come oldest first; type is CREATED, APPROVED, REJECTED, SETTLED, CANCELLED or HANDED_OVER;
// each approval is an event APPROVED and each settlement an event SETTLED; note is the reason, the reference or the note of a handover
// owner is at first the person of createdBy, which never changes
// a case that was handed over also has handovers, in the list too, oldest first; the field is missing on all others:
//   "handovers": [{ "from": { "id": "user-nora", "name": "Nora Lind" }, "to": { "id": "user-niels", "name": "Niels Aro" },
//                   "at": "2027-03-10T09:40:00.000Z", "by": { "id": "user-nora", "name": "Nora Lind" }, "note": "On holiday" }]
```

The CSV file of the export has the columns `id,createdAt,status,client,side,asset,currency,amount,desk,feePct,feeAmount,createdBy,note,settledAmount`,
with a header line. `client`, `desk` and `createdBy` are names; `note` is the note of the last event, or empty.
