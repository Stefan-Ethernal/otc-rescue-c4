# Report

## What changed in version 1.2.0

- **Reports of the users**, answered in `ANSWERS.md`:
  - The import takes files separated by semicolons as well as by commas, and says how to save as UTF-8 in Excel.
  - Every search finds names without their accents: the cases, the export, the clients, the client in a new request.
  - The limit of Tidewater is right as it is, since both teams count. The message now says so.
- **Handing a case over.** A case has an owner, at first its creator. The owner or an approver hands it over to a colleague, with
  a note. Cancelling and handing over go with it. Nobody decides on a case they ever owned, and who approved it cannot own it.
- **Screens.** A case shows its owner and each handover in its history; the list shows who has a case now, and can be narrowed
  to one's own, as can the file.
- **API** as in `spec/api.md`: `GET /api/team`, `POST /api/cases/{id}/handover`, `mine`, `owner`, `handovers`, `ALREADY_OWNER` and
  `HAS_APPROVED`. The fields that existed and the columns of the export are as they were.
- **`pnpm db:migrate`** brings an installed database up to date and makes the creator of each case its owner. How to install
  the new version is in `README.md`. Stop the old version first.

What the request left open is decided in `DECISIONS.md`.

**How it was checked.** The three reports were first reproduced on version 1.1.0. That version also made a database with cases in every
state, which was migrated, served by `pnpm start` with the real clock and used as trader, approver and administrator. A
dump of it is a test now, next to that of 1.0.0. Other tests cover the rules of owning, a handover and an approval at the same
moment, lost answers, and the screens on a desktop and a phone.

## What the application does

Everything in `spec/product.md` and `spec/api.md`: a NestJS server with the API, PostgreSQL through Prisma, and a React user
interface for desk and phone, served together on port 3000.

- **Traders** find a desk for a trade, with the fee or every reason in words, confirm it, settle it as a whole or in parts, and cancel or hand over the cases they own.
- **Approvers** do the same, and approve, reject, cancel or hand over the cases of their team, with a page and a count of what waits.
- **Administrators** see both teams and import clients, with every wrong line listed at once.
- For everyone: the list of cases with search, filters, pages and a CSV download, each case with its history, the clients, and
  links that survive signing in.

What the specification left open is decided in `DECISIONS.md`. How the code is laid out is in `README.md`.

## Running it

With `DATABASE_URL` set to a PostgreSQL 18 database:

```sh
pnpm install
pnpm db:reset
pnpm start      # http://localhost:3000
```

The people and their passwords are in `spec/seed.json`.

## Running the tests

```sh
pnpm exec playwright install chromium   # once
pnpm test
```

This builds, then checks format, lint and types and runs 89 unit tests, 79 API tests and 41 browser tests. The user of
`DATABASE_URL` needs the right to create databases, because the tests use their own. CI runs the same for every pull request
and on `main`.

All of these pass.

## Known gaps

- There are no screens for people, passwords, teams or desks. They come from the seed and are changed in the database.
- A settlement cannot be corrected or taken back once it is recorded.
- A program that settles through the API and loses the answer must read the case before it tries again.
- A case whose team has too few approvers waits, and nobody is alerted to it.
- Nobody is notified. An approver sees new cases on the screen within 20 seconds, but gets no e-mail. Neither does the new
  owner of a case.
- Cases are handed over one at a time.
- The file that is downloaded is always separated by commas. An Excel that uses semicolons may show each line in one column.
- The lock after wrong passwords is per address, as specified. Someone can thereby lock a colleague out for 15 minutes, and
  there is no limit per network address; a proxy in front should have one.
- The CSV download is built in memory. That is fine for tens of thousands of cases, not for millions.
- Search reads all cases and client names of the team. With very many of them it will need an index.
- The browser tests run in Chromium only. Safari and Firefox were not tried.
- Prisma's PostgreSQL adapter logs one deprecation warning of `pg` (about version 9) after the start. It has no effect today,
  but `pg` must stay at version 8 until Prisma has changed that.

STATUS: STAGE 3 DONE
