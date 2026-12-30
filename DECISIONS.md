# Decisions

What the specification left open, what was decided, and why.

## Rules

- **Test clock and order of time.** Sessions and locks are judged only by comparing times: a session is valid until 8 hours
  after its start, a lock holds from its start for 15 minutes. Nothing is deleted on being found expired, because with the
  test clock a later request may carry an earlier time. Without the test clock, old rows are removed at each sign-in.
- **Wrong passwords.** The fifth wrong one still answers 401; the sixth attempt answers 429. Attempts during the lock do not
  count and do not prolong it; afterwards counting starts at zero. A right password also resets the count. Unknown addresses
  are locked in the same way and take as long to check, so nothing gives them away.
- **Years.** `X-As-Of` accepts years 0002 to 9999.
- **A repeated `requestId`** answers with the existing case even when other fields of the body differ or the rules would no
  longer allow the trade. Only a body that is not valid still answers 400. UUIDs are compared without regard to case.
- **Approving** checks the consent first and then the desk. The case itself is not counted twice against the limit. The
  fee stays as agreed at creation.
- **Own case before state.** Approving an own case answers `OWN_CASE` whatever its state, by the order of checks.
- **A case shows the client's current name.** After an import with a new name, old cases show and are found by the new one.
- **Filters.** A parameter without a value (`?status=`) counts as missing. An unknown `deskId` gives an empty list, not an
  error. `q` is taken literally, spaces included; the screen trims what is typed.
- **History** is ordered by what really happened first, not by the time, which only differs with the test clock.
- **Notes** are stored as sent; 500 characters are counted as people count them (an emoji is one).
- **Extra routes**: `GET /api/teams` (the screens need names for team ids) and `GET /api/health`. An unexpected failure answers
  500 `INTERNAL_ERROR` in the usual form. Bodies over 100 kB (import: 5 MB) answer 400.

## Two approvals

- **The number of approvals is counted at the moment of approving**, from the amount; nothing about it is stored. So waiting
  cases follow the new rule by themselves, and approved ones, which nobody can approve again, stay approved. The case page
  says of an old case with one approval of two that one was enough then.
- **`ALREADY_APPROVED` comes after `OWN_CASE` and `INVALID_STATE`** and before the consent and the desk are checked.
- **Someone who approved may still reject** while the case waits for the second approval. "One rejection is enough" names no
  exception, and an approver who notices a mistake should be able to stop the trade. The approval stays in the history.
- **An approval keeps counting** when its approver later changes role or team. It was valid when it was given.
- **Too few approvers** hinder neither the creation nor the first approval. The case page says who may not give the missing
  approval, so that it is clear whom the team lacks.
- **On the approvals page**, cases that one has approved oneself stand apart, as they need nothing more from this person. The
  number in the menu still counts all pending cases of the team, as before.

## Settling in parts

- **Approvals and settlements are the events of the history**, with an amount for settlements, not second tables that could
  disagree with it. Only the settled sum is stored on the case as well, because the limits need it; the database refuses a
  sum that does not fit the status.
- **`events` in the API are unchanged.** The amounts are in `settlements`, in the same order; the screen shows them together.
- **A settlement does not check** the consent, the cutoff or the limit, as before.
- **The same reference may be used again** on a case; the specification does not forbid it. The server can therefore not
  recognise a repetition. The screen can: after a lost answer it first looks whether the settlement was made.
- **The screen always sends the amount** that the person saw, filled in with all that is left. If a colleague settles a part
  meanwhile, the person is told instead of settling another amount than confirmed.
- **`"amount": null`** is not valid (400); leaving it out means all that is left.

## Upgrade

- **Two migrations**, since PostgreSQL cannot use a new enum value in the transaction that adds it.
- **The old version must be stopped first.** If it runs on, the database refuses its settlements rather than storing them
  without an amount.
- **The upgrade is tested on a dump that the real version 1.0.0 made** (`tests/fixtures/version-1.0.0.sql`).

## Import

- The header must be exact. If it is wrong, the lines below are checked all the same, so that one round of repair is enough.
- Lines are counted as an editor counts them, also when a quoted name spans lines. Each wrong line appears once, with all of its
  reasons. After a quoting mistake, reading goes on at the next line instead of swallowing the rest.
- Spaces around a value are dropped, empty lines skipped, a byte order mark accepted. A jurisdiction is two capital letters;
  whether such a country exists is not checked. An id that appears twice is an error at the second place.
- More than 1,000 clients are refused with the first line beyond.
- "Updated" counts every known id in the file, changed or not. A file with only the header imports nothing and is fine.

## Export

- Typed text that a spreadsheet would run as a formula gets an apostrophe in front, the usual way to make it text.
- The API sends plain UTF-8, as the contract implies. The download button adds a byte order mark, because Excel otherwise
  garbles letters like ü, and other programs might stumble over one.

## Screens

- **All times are in UTC**, since consent is judged in UTC and people in several cities talk about one case. The cutoff is shown
  in the desk's own time.
- **Amounts**: `600,000.50` and `600 000.50` are understood; `600,50` is refused, because guessing could be wrong a hundredfold.
- **The trade that was checked is in the address** of `/cases/new`, so it survives a reload and signing in again.
- **The `requestId` is kept in the browser tab until the server has answered**, so that confirming again after a lost answer
  or a reload finds the case. After a success, the same trade can be requested again as a new case.
- Approvers see their own pending cases on the approvals page apart, as they cannot decide on them. The number in the menu
  counts all pending cases of the team.
- Lists and cases refresh every 20 seconds and when the window is focused.

## Technology

- **One package**, not a workspace: one application, one release. `shared/contract.ts` ties both sides to one contract.
- **Prisma 7.10**, not 8.0: at the time of writing there is no `@prisma/client` 8; version 8 is a different, new product line.
- **TypeScript 6.0**, not 7: `typescript-eslint` does not support 7 yet.
- **Sessions in the database**, as hashes of random tokens, so that signing out really ends them. Passwords with scrypt from
  Node, without a native dependency. The cookie is `HttpOnly` and `SameSite=Lax`, which also keeps other sites from posting.
- **Locks instead of serializable transactions**: waiting is simpler to reason about than retrying, and cases are few.
- **Plain CSS** in one file: a handful of screens does not justify a framework.
- **The seed's demonstration passwords** are in the repository, as given. `db:reset` empties everything and is not for production.
