import { Injectable } from '@nestjs/common';
import type { CaseDto, CasePage, UserDto } from '../../shared/contract.js';
import { searchKey } from '../../shared/search.js';
import { ApiError } from '../common/api-error.js';
import { type Db, PrismaService } from '../common/prisma.service.js';
import { visibleTo } from '../common/visibility.js';
import { csvLine, spreadsheetText } from '../domain/csv.js';
import { Prisma } from '../generated/prisma/client.js';
import { caseInclude, summaryInclude, toCaseDto, toSummaryDto } from './case.mapper.js';
import type { CaseFilter, CaseListQuery } from './case.schemas.js';

const EXPORT_COLUMNS = [
  'id',
  'createdAt',
  'status',
  'client',
  'side',
  'asset',
  'currency',
  'amount',
  'desk',
  'feePct',
  'feeAmount',
  'createdBy',
  'note',
  'settledAmount',
];

interface ExportRow {
  id: string;
  createdAt: Date;
  status: string;
  client: string;
  side: string;
  asset: string;
  currency: string;
  amount: string;
  desk: string;
  feePct: string;
  feeAmount: string;
  createdBy: string;
  note: string | null;
  settledAmount: string;
}

/** Reading cases: one, a page of the list, and the export. */
@Injectable()
export class CaseQueriesService {
  constructor(private readonly prisma: PrismaService) {}

  async get(id: string, user: UserDto, db: Db = this.prisma): Promise<CaseDto> {
    const row = await db.case.findFirst({
      where: { ...visibleTo(user), id },
      include: caseInclude,
    });
    if (!row) throw new ApiError('NOT_FOUND', 'There is no such case.');
    return toCaseDto(row);
  }

  async list({ page, pageSize, ...filter }: CaseListQuery, user: UserDto): Promise<CasePage> {
    const where = await this.where(filter, user);
    const [count] = await this.prisma.$queryRaw<[{ total: number }]>`
      SELECT count(*)::int AS total FROM trade_case c JOIN client ON client.id = c.client_id WHERE ${where}`;
    const { total } = count;
    const offset = (page - 1) * pageSize;
    if (offset >= total) return { items: [], total, page, pageSize };

    const ids = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT c.id FROM trade_case c JOIN client ON client.id = c.client_id WHERE ${where}
      ORDER BY c.created_at DESC, c.number DESC LIMIT ${pageSize} OFFSET ${offset}`;
    const rows = await this.prisma.case.findMany({
      where: { id: { in: ids.map((row) => row.id) } },
      include: summaryInclude,
      orderBy: [{ createdAt: 'desc' }, { number: 'desc' }],
    });
    return { items: rows.map(toSummaryDto), total, page, pageSize };
  }

  async exportCsv(filter: CaseFilter, user: UserDto): Promise<string> {
    const where = await this.where(filter, user);
    const rows = await this.prisma.$queryRaw<ExportRow[]>`
      SELECT c.id, c.created_at AS "createdAt", c.status::text, client.name AS client, c.side::text, c.asset::text,
             c.currency, c.amount::text, desk.name AS desk, c.fee_pct::text AS "feePct",
             c.fee_amount::text AS "feeAmount", creator.name AS "createdBy", last_event.note,
             c.settled_amount::text AS "settledAmount"
      FROM trade_case c
      JOIN client ON client.id = c.client_id
      JOIN desk ON desk.id = c.desk_id
      JOIN app_user creator ON creator.id = c.created_by_id
      LEFT JOIN LATERAL (
        SELECT note FROM case_event e WHERE e.case_id = c.id ORDER BY e.id DESC LIMIT 1
      ) last_event ON true
      WHERE ${where}
      ORDER BY c.created_at DESC, c.number DESC`;
    const lines = rows.map((row) =>
      csvLine([
        row.id,
        row.createdAt.toISOString(),
        row.status,
        spreadsheetText(row.client),
        row.side,
        row.asset,
        row.currency,
        row.amount,
        spreadsheetText(row.desk),
        row.feePct,
        row.feeAmount,
        spreadsheetText(row.createdBy),
        spreadsheetText(row.note ?? ''),
        row.settledAmount,
      ]),
    );
    return csvLine(EXPORT_COLUMNS) + lines.join('');
  }

  /** The list and the export use the same condition, so that the file holds what the screen shows. */
  private async where({ status, deskId, q, mine }: CaseFilter, user: UserDto): Promise<Prisma.Sql> {
    const { teamId } = visibleTo(user);
    const conditions = [Prisma.sql`true`];
    if (teamId) conditions.push(Prisma.sql`c.team_id = ${teamId}`);
    if (status) conditions.push(Prisma.sql`c.status = ${status}::case_status`);
    if (deskId) conditions.push(Prisma.sql`c.desk_id = ${deskId}`);
    if (mine) conditions.push(Prisma.sql`c.owner_id = ${user.id}`);
    if (q) {
      // `strpos` and not `LIKE`, in which `%`, `_` and `\` have a meaning.
      const clientIds = await this.clientsNamed(q, user);
      conditions.push(
        Prisma.sql`(strpos(lower(c.id), lower(${q})) > 0 OR c.client_id = ANY(${clientIds}::text[]))`,
      );
    }
    return Prisma.join(conditions, ' AND ');
  }

  /** The clients whose name contains the text. Compared here and not in SQL, so that every search follows one rule. */
  private async clientsNamed(text: string, user: UserDto): Promise<string[]> {
    const wanted = searchKey(text);
    if (wanted === '') return [];
    const clients = await this.prisma.client.findMany({
      where: visibleTo(user),
      select: { id: true, name: true },
    });
    return clients.filter((c) => searchKey(c.name).includes(wanted)).map((c) => c.id);
  }
}
