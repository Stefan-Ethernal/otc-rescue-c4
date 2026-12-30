import { Injectable } from '@nestjs/common';
import type { ClientDto, ImportResult, TeamDto, UserDto } from '../../shared/contract.js';
import { ApiError } from '../common/api-error.js';
import { type Db, lockName, PrismaService } from '../common/prisma.service.js';
import { visibleTo } from '../common/visibility.js';
import { type ClientRow, readClientFile } from '../domain/client-import.js';
import { isConsentValid, utcDay } from '../domain/consent.js';
import { byName } from '../domain/eligibility.js';
import type { Client } from '../generated/prisma/client.js';

@Injectable()
export class ClientsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: UserDto, now: Date): Promise<ClientDto[]> {
    const clients = await this.prisma.client.findMany({ where: visibleTo(user) });
    return clients
      .map((c) => toClientDto(c, now))
      .sort((a, b) => byName(a.name, b.name) || byName(a.id, b.id));
  }

  async get(db: Db, id: string, user: UserDto, now: Date): Promise<ClientDto> {
    const client = await db.client.findFirst({ where: { ...visibleTo(user), id } });
    if (!client) throw new ApiError('NOT_FOUND', 'There is no such client.');
    return toClientDto(client, now);
  }

  /** The teams whose clients and cases the person sees. */
  async teams(user: UserDto): Promise<TeamDto[]> {
    const teams = await this.prisma.team.findMany({
      where: { id: visibleTo(user).teamId },
      select: { id: true, name: true },
    });
    return teams.sort((a, b) => byName(a.name, b.name));
  }

  /** All of the file or, when any line is wrong, nothing of it. */
  async import(text: string): Promise<ImportResult> {
    return this.prisma.$transaction(async (tx) => {
      await lockName(tx, 'client-import');
      const teams = await tx.team.findMany({ select: { id: true }, orderBy: { id: 'asc' } });
      const existing = await tx.client.findMany({ select: { id: true, teamId: true } });
      const teamOfClient = new Map(existing.map((c) => [c.id, c.teamId]));

      const { rows, errors } = readClientFile(text, new Set(teams.map((t) => t.id)), teamOfClient);
      if (errors.length > 0) {
        const lines = errors.length === 1 ? 'One line is' : `${errors.length} lines are`;
        throw new ApiError('IMPORT_INVALID', `${lines} wrong. Nothing was imported.`, { errors });
      }
      await this.save(tx, rows);
      const updated = rows.filter((r) => teamOfClient.has(r.id)).length;
      return { created: rows.length - updated, updated };
    });
  }

  private async save(tx: Db, rows: ClientRow[]): Promise<void> {
    const column = (name: keyof ClientRow) => rows.map((r) => r[name]);
    await tx.$executeRaw`
      INSERT INTO client (id, name, jurisdiction, consent_expires_on, team_id)
      SELECT * FROM unnest(
        ${column('id')}::text[], ${column('name')}::text[], ${column('jurisdiction')}::text[],
        ${column('consentExpiresOn')}::text[]::date[], ${column('teamId')}::text[])
      ON CONFLICT (id) DO UPDATE SET
        name = excluded.name,
        jurisdiction = excluded.jurisdiction,
        consent_expires_on = excluded.consent_expires_on`;
  }
}

function toClientDto(client: Client, now: Date): ClientDto {
  const consentExpiresOn = utcDay(client.consentExpiresOn);
  return {
    id: client.id,
    name: client.name,
    jurisdiction: client.jurisdiction,
    consentExpiresOn,
    teamId: client.teamId,
    consentValid: isConsentValid(consentExpiresOn, now),
  };
}
