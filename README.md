# OTC Rescue

Finds another desk for trades that failed elsewhere, and follows each case until it is settled.

- `spec/product.md`: the product, its people and rules. `spec/api.md`: the contract of the API, which other programs use.
  `spec/seed.json`: the first data, with the passwords for the demonstration.
- `DECISIONS.md`: what the specification left open, what was decided and why.
- `REPORT.md`: the state of the release and its known gaps.

## Running it

Needs Node 24, pnpm and PostgreSQL 18 (the version it is tested with; the database must be in UTF-8).

```sh
export DATABASE_URL=postgresql://user:password@localhost:5432/otc_rescue
pnpm install
pnpm db:reset   # creates the schema, EMPTIES every table and loads spec/seed.json
pnpm start      # builds, migrates and serves everything on http://localhost:3000
```

To install a new version over an older one, stop the server, make a backup of the database (`pg_dump`), then:

```sh
git pull
pnpm install
pnpm db:migrate # brings the database up to the new version and keeps its data; does nothing when it is up to date
pnpm start      # would migrate as well
```

Never run `pnpm db:reset` there. The old version cannot create cases in the new database, so do not let it run on.

Sign in for example as `nora.lind@otc.example` / `nora-demo` (trader), `nadia.berg@otc.example` / `nadia-demo` (approver)
or `adam.frost@otc.example` / `adam-demo` (administrator).

| Variable       | Meaning                                                                                      |
| -------------- | -------------------------------------------------------------------------------------------- |
| `DATABASE_URL` | the database, required                                                                       |
| `PORT`         | 3000 when missing                                                                            |
| `TEST_CLOCK`   | `1` lets the header `X-As-Of` set the time of a request. For tests only, never in production |

In production, put a proxy with HTTPS in front that sets `X-Forwarded-Proto` (the session cookie is then `Secure`), and
let it watch `GET /api/health`. `pnpm start:built` starts without building.

## Changing it

```sh
pnpm dev        # http://localhost:5173, restarts and reloads on changes
pnpm test       # everything below, as CI runs it
```

| Command                                            | Checks                                                                                                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `pnpm format:check`, `pnpm lint`, `pnpm typecheck` | the code itself (`pnpm format` repairs the format)                                                                       |
| `pnpm test:unit`                                   | the rules in `server/domain`, without a database                                                                         |
| `pnpm test:api`                                    | the contract, over HTTP against the built server                                                                         |
| `pnpm test:e2e`                                    | the screens in Chromium, on a desktop and a phone, with screenshots in `test-results/screens` and an accessibility check |

The first time, `pnpm exec playwright install chromium` fetches the browser. The API and browser tests never touch the
database of `DATABASE_URL`: they create their own next to it, named `<name>_test_…`, so the user needs `CREATEDB`.

Changes go to `main` by a pull request with a green CI (`.github/workflows/ci.yml`).

## Finding one's way

```
shared/contract.ts   the shapes and names of spec/api.md, used by both sides
shared/search.ts     what a search takes for the same text, used by every search on both sides
server/domain/       the rules as plain functions: money, eligibility, consent, CSV, import. No database, no clock
server/common/       the request (time, body, query), errors, the database, who sees which team
server/auth/         sessions, passwords, the lock after wrong ones, the guard on every route
server/cases/        cases.service.ts changes cases, case-queries.service.ts reads them
server/clients/, server/desks/, server/team/
prisma/              schema, migrations and the seed
web/src/pages/       one file per screen;  web/src/words.ts: how codes are said in words
tests/               unit, api, e2e
```

What to know before changing something:

- **Time** comes only from `@Now()`. Never call `new Date()` for a rule, or the test clock will not reach it.
- **Money** is a `bigint` of cents in the server and a string in the API. Never a float.
- **Team separation** is `visibleTo(user)`. Every query on someone's behalf must contain it.
- **The order of checks** (401, 403, 400, 404, 403, 409, 422) is part of the contract. The guard does the first two before
  the body is even parsed; that is why Nest's body parser is off and `@JsonBody` parses it.
- **Races** are settled by locks in the database: a request id by an advisory lock, a desk's limit by locking the
  desk's row, a case by locking its row. Anything new that changes a case goes through `CasesService.change`.
- **Approvals, settlements and handovers** are events of the case (`case_event`), not tables of their own. Who ever owned a
  case is its creator and everybody in `case_event.to_id`; `trade_case.owner_id` is who owns it now. `trade_case.settled_amount` is
  the sum of the settlements; check constraints tie it to the status.
- **A new migration**: change `prisma/schema.prisma`, then `pnpm exec prisma migrate dev --name what-changes`. It is applied by
  `pnpm db:migrate`, `pnpm start` and `pnpm db:reset`. Never change one that was delivered. `tests/api/upgrade*.test.ts` run
  them on databases that versions 1.0.0 and 1.1.0 made.
- **A new desk or user** is data, not code. There is no screen for it yet.
