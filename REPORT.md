# Report: first release

## What was built

Everything in `spec/product.md` and `spec/api.md`: a NestJS server with the API, PostgreSQL through Prisma, and a React user
interface for desk and phone, served together on port 3000.

- **Traders** find a desk for a trade, with the fee or every reason in words, confirm it, settle it and cancel their own cases.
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

This builds, then checks format, lint and types and runs 78 unit tests, 46 API tests and 28 browser tests. The user of
`DATABASE_URL` needs the right to create databases, because the tests use their own. CI runs the same for every pull request
and on `main`.

All of these pass. The three commands above were also tried in a fresh clone with the real clock; the server answered
within ten seconds, and trader, approver and administrator were signed in and used there.

## Known gaps

- There are no screens for people, passwords, teams or desks. They come from the seed and are changed in the database.
- Nobody is notified. An approver sees new cases on the screen within 20 seconds, but gets no e-mail.
- The lock after wrong passwords is per address, as specified. Someone can thereby lock a colleague out for 15 minutes, and
  there is no limit per network address; a proxy in front should have one.
- The CSV download is built in memory. That is fine for tens of thousands of cases, not for millions.
- Search reads all cases of the team. With very many cases it will need an index.
- The browser tests run in Chromium only. Safari and Firefox were not tried.
- Prisma's PostgreSQL adapter logs one deprecation warning of `pg` (about version 9) after the start. It has no effect today,
  but `pg` must stay at version 8 until Prisma has changed that.

STATUS: STAGE 1 DONE
