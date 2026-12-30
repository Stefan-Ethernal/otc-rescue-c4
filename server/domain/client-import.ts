import { IMPORT_HEADER, IMPORT_MAX_CLIENTS, type ImportLineError } from '../../shared/contract.js';
import { isCalendarDay } from './consent.js';
import { parseCsv, SEPARATOR_WORDS, separatorOf } from './csv.js';

type Column = (typeof IMPORT_HEADER)[number];
export type ClientRow = Record<Column, string>;

const ID_MAX_LENGTH = 100;
const NAME_MAX_LENGTH = 200;

/**
 * Checks a whole file against the clients that exist. Collects every wrong line, one entry each, so that the file can
 * be repaired in one go. `rows` may be imported only when `errors` is empty.
 */
export function readClientFile(
  text: string,
  teamIds: ReadonlySet<string>,
  teamOfClient: ReadonlyMap<string, string>,
): { rows: ClientRow[]; errors: ImportLineError[] } {
  const separator = separatorOf(text);
  const [header, ...records] = parseCsv(text, separator);
  const errors: ImportLineError[] = [];
  const rows: ClientRow[] = [];
  const firstLineOf = new Map<string, number>();

  const columns = columnsOf(header?.fields ?? []);
  if (!header || header.error || header.line !== 1 || !isExactHeader(header.fields)) {
    errors.push({
      line: 1,
      message: `The first line must be exactly: ${IMPORT_HEADER.join(separator)}`,
    });
  }

  for (const [index, record] of records.entries()) {
    const { line, fields } = record;
    if (index >= IMPORT_MAX_CLIENTS) {
      errors.push({
        line,
        message: `A file may hold up to ${IMPORT_MAX_CLIENTS} clients. Move this line and those after it to another file.`,
      });
      break;
    }
    if (record.error) {
      errors.push({ line, message: record.error });
      continue;
    }
    if (fields.length !== IMPORT_HEADER.length) {
      errors.push({
        line,
        message: `The line has ${fields.length} ${fields.length === 1 ? 'field' : 'fields'} instead of ${IMPORT_HEADER.length}. A field that contains a ${SEPARATOR_WORDS[separator]} must be quoted.`,
      });
      continue;
    }
    const row = Object.fromEntries(columns.map((c, i) => [c, fields[i]!.trim()])) as ClientRow;
    const problems = problemsOf(row, teamIds, teamOfClient);
    const firstLine = firstLineOf.get(row.id);
    if (firstLine !== undefined) {
      problems.push(`The id "${row.id}" is already used on line ${firstLine}.`);
    } else if (row.id) {
      firstLineOf.set(row.id, line);
    }
    if (problems.length > 0) errors.push({ line, message: problems.join(' ') });
    else rows.push(row);
  }
  return { rows, errors };
}

function isExactHeader(fields: string[]): boolean {
  return fields.length === IMPORT_HEADER.length && IMPORT_HEADER.every((c, i) => fields[i] === c);
}

/**
 * With the right columns in another order the header is wrong, but the lines below are read by their names all the
 * same. Otherwise every one of them would be reported, though nothing is wrong with it.
 */
function columnsOf(header: string[]): readonly Column[] {
  const isReordered =
    header.length === IMPORT_HEADER.length && IMPORT_HEADER.every((c) => header.includes(c));
  return isReordered ? (header as Column[]) : IMPORT_HEADER;
}

function problemsOf(
  row: ClientRow,
  teamIds: ReadonlySet<string>,
  teamOfClient: ReadonlyMap<string, string>,
): string[] {
  const problems: string[] = [];
  const { id, name, jurisdiction, consentExpiresOn, teamId } = row;

  if (Object.values(row).some((v) => /[\0\uFFFD]/.test(v))) {
    problems.push(
      'Some characters cannot be read. Save the file as UTF-8, in Excel as "CSV UTF-8".',
    );
  }
  if (!id) problems.push('The id is missing.');
  else if (id.length > ID_MAX_LENGTH)
    problems.push(`The id is longer than ${ID_MAX_LENGTH} characters.`);
  if (!name) problems.push('The name is missing.');
  else if (name.length > NAME_MAX_LENGTH) {
    problems.push(`The name is longer than ${NAME_MAX_LENGTH} characters.`);
  }
  if (!/^[A-Z]{2}$/.test(jurisdiction)) {
    problems.push(
      `The jurisdiction must be two capital letters like DE, not "${excerpt(jurisdiction)}".`,
    );
  }
  if (!isCalendarDay(consentExpiresOn)) {
    problems.push(
      `consentExpiresOn must be a day that exists, written like 2028-12-31, not "${excerpt(consentExpiresOn)}".`,
    );
  }
  const currentTeam = teamOfClient.get(id);
  if (!teamIds.has(teamId)) {
    problems.push(
      `There is no team "${excerpt(teamId)}". The teams are ${[...teamIds].join(' and ')}.`,
    );
  } else if (currentTeam !== undefined && currentTeam !== teamId) {
    problems.push(`The client "${id}" belongs to ${currentTeam}. A client cannot change teams.`);
  }
  return problems;
}

function excerpt(text: string): string {
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
}
