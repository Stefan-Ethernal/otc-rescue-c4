export interface CsvRecord {
  /** The line of the file on which the record starts, from 1. */
  line: number;
  fields: string[];
  /** Why the record cannot be read, if so. */
  error?: string;
}

/** What stands between two fields. Excel writes semicolons in countries where the comma is the decimal sign. */
export type Separator = ',' | ';';

/** The separator that splits the first line that is not empty into more fields. */
export function separatorOf(input: string): Separator {
  const text = input.replace(/^\uFEFF?[\r\n]*/, '');
  const fieldCount = (separator: Separator) => readRecord(text, 0, separator).fields.length;
  return fieldCount(';') > fieldCount(',') ? ';' : ',';
}

/**
 * Reads values with quoted fields (RFC 4180) between commas or semicolons. Empty lines are skipped.
 *
 * A mistake in the quoting would make a plain parser swallow the lines that follow, and with them their own
 * mistakes. Here a record that cannot be read ends with the line it started on, and reading goes on at the next one.
 */
export function parseCsv(input: string, separator: Separator = ','): CsvRecord[] {
  const text = input.replace(/^\uFEFF/, '');
  const records: CsvRecord[] = [];
  let position = 0;
  let line = 1;

  while (position < text.length) {
    const record = readRecord(text, position, separator);
    if (record.error) {
      records.push({ line, fields: [], error: record.error });
      position = afterLine(text, position);
      line += 1;
      continue;
    }
    if (record.fields.length > 1 || record.fields[0] !== '') {
      records.push({ line, fields: record.fields });
    }
    line += countLineBreaks(text.slice(position, record.end));
    position = record.end;
  }
  return records;
}

export const SEPARATOR_WORDS: Record<Separator, string> = { ',': 'comma', ';': 'semicolon' };

function readRecord(
  text: string,
  start: number,
  separator: Separator,
): { fields: string[]; end: number; error?: string } {
  const fields: string[] = [];
  const ends = `${separator}\r\n`;
  let position = start;
  for (;;) {
    let value = '';
    if (text[position] === '"') {
      position += 1;
      for (;;) {
        const quote = text.indexOf('"', position);
        if (quote === -1)
          return { fields, end: position, error: 'A quote is opened but never closed.' };
        value += text.slice(position, quote);
        position = quote + 1;
        if (text[position] !== '"') break;
        value += '"';
        position += 1;
      }
      const next = text[position];
      if (next !== undefined && !ends.includes(next)) {
        return {
          fields,
          end: position,
          error: `The quotes are wrong: a quoted field must end with a quote followed by a ${SEPARATOR_WORDS[separator]}, and quotes inside it must be doubled.`,
        };
      }
    } else {
      const from = position;
      while (position < text.length && !ends.includes(text[position]!)) position += 1;
      value = text.slice(from, position);
      if (value.includes('"')) {
        return {
          fields,
          end: position,
          error:
            'The quotes are wrong: a field that contains quotes must be quoted as a whole, with the quotes inside it doubled.',
        };
      }
    }
    fields.push(value);
    if (text[position] !== separator) return { fields, end: afterLineBreak(text, position) };
    position += 1;
  }
}

function afterLine(text: string, position: number): number {
  while (position < text.length && !'\r\n'.includes(text[position]!)) position += 1;
  return afterLineBreak(text, position);
}

function afterLineBreak(text: string, position: number): number {
  if (text.startsWith('\r\n', position)) return position + 2;
  return position < text.length ? position + 1 : position;
}

function countLineBreaks(text: string): number {
  return text.match(/\r\n|\r|\n/g)?.length ?? 0;
}

/** Writes one line of a CSV file. */
export function csvLine(fields: string[]): string {
  return (
    fields.map((f) => (/[",\r\n]/.test(f) ? `"${f.replaceAll('"', '""')}"` : f)).join(',') + '\r\n'
  );
}

/**
 * Text that a person typed, made safe for a spreadsheet. A cell that starts with one of these characters would be
 * run as a formula, quoted or not; the apostrophe in front makes it text.
 */
export function spreadsheetText(text: string): string {
  return /^[\s\p{Cc}\p{Cf}]*[=+\-@＝＋－＠]/u.test(text) || /^[\t\r\n]/.test(text)
    ? `'${text}`
    : text;
}
