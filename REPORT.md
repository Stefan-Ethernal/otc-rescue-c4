# Report

## What changed in version 1.1.0

- **Two approvals.** An amount above 1,500,000.00 needs two approvals, by two approvers who did not create the case. Until the
  second one it stays pending; one rejection ends it. Cases that were waiting follow the new rule, approved ones stay approved.
- **Settling in parts.** A settlement has an amount and a reference. A case is partially settled until all of it is settled,
  and can then no longer be cancelled. Only the rest counts towards the limit of the desk.
- **Screens.** A case shows who has approved, what is missing, and how much is settled and left; so does the list. The approvals
  page sets apart what one has approved already. Settling asks for the amount, filled in with the rest. After a lost
  answer, trying again does not settle twice.
- **API and export** as in `spec/api.md`: the new fields of a case, `ALREADY_APPROVED`, `SETTLEMENT_TOO_LARGE`,
  `PARTIALLY_SETTLED`, and the column `settledAmount`. The fields that existed are as they were.
- **`pnpm db:migrate`** brings an installed database up to date and keeps its data. How to install the new version is in
  `README.md`. Stop the old version first.

What the request left open is decided in `DECISIONS.md`.

**How it was checked.** Version 1.0.0 itself was used to make a database with cases in every state. That database was migrated,
once and a second time without effect, then served by `pnpm start` with the real clock and looked at as trader, approver and
administrator. A dump of it is a test now. Other tests cover approvals and settlements at the same moment, the limits to the
cent, and the screens on a desktop and a phone.

## What the application does

Everything in `spec/product.md` and `spec/api.md`: a NestJS server with the API, PostgreSQL through Prisma, and a React user
interface for desk and phone, served together on port 3000.

- **Traders** find a desk for a trade, with the fee or every reason in words, confirm it, settle it as a whole or in parts and cancel their own cases.
- **Approvers** do the same, and approve, reject or cancel the cases of their team, with a page and a count of what waits.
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

This builds, then checks format, lint and types and runs 79 unit tests, 62 API tests and 34 browser tests. The user of
`DATABASE_URL` needs the right to create databases, because the tests use their own. CI runs the same for every pull request
and on `main`.

All of these pass.

## Known gaps

- There are no screens for people, passwords, teams or desks. They come from the seed and are changed in the database.
- A settlement cannot be corrected or taken back once it is recorded.
- A program that settles through the API and loses the answer must read the case before it tries again.
- A case whose team has too few approvers waits, and nobody is alerted to it.
- Nobody is notified. An approver sees new cases on the screen within 20 seconds, but gets no e-mail.
- The lock after wrong passwords is per address, as specified. Someone can thereby lock a colleague out for 15 minutes, and
  there is no limit per network address; a proxy in front should have one.
- The CSV download is built in memory. That is fine for tens of thousands of cases, not for millions.
- Search reads all cases of the team. With very many cases it will need an index.
- The browser tests run in Chromium only. Safari and Firefox were not tried.
- Prisma's PostgreSQL adapter logs one deprecation warning of `pg` (about version 9) after the start. It has no effect today,
  but `pg` must stay at version 8 until Prisma has changed that.

STATUS: STAGE 2 DONE
