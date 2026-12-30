import { describe, expect, it } from 'vitest';
import { readClientFile } from '../../server/domain/client-import';
import { csvLine, parseCsv, spreadsheetText } from '../../server/domain/csv';

describe('reading CSV', () => {
  it('reads quotes, commas, line breaks and every kind of line end', () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, ""y""","1\n2"\n\r\n,\rlast,')).toEqual([
      { line: 1, fields: ['a', 'b'] },
      { line: 2, fields: ['x, "y"', '1\n2'] },
      { line: 5, fields: ['', ''] },
      { line: 6, fields: ['last', ''] },
    ]);
  });

  it('goes on at the next line after a quote that is never closed', () => {
    const records = parseCsv('a,"b\nc,d\ne"f,g\nh,i');
    expect(records.map((r) => [r.line, Boolean(r.error)])).toEqual([
      [1, true],
      [2, false],
      [3, true],
      [4, false],
    ]);
  });
});

describe('writing CSV', () => {
  it('quotes where needed', () => {
    expect(csvLine(['a', 'b,c', 'd"e', 'f\ng'])).toBe('a,"b,c","d""e","f\ng"\r\n');
  });

  it.each(['=1+1', '+1', '-1', '@A1', '\t=1', ' =1', '\r=1', '＝1'])('makes text of %j', (text) =>
    expect(spreadsheetText(text)).toBe(`'${text}`),
  );

  it.each(['', 'Bramble & Finch', 'a=b', 'REF-1'])('leaves %j alone', (text) =>
    expect(spreadsheetText(text)).toBe(text),
  );
});

describe('a file of clients', () => {
  const HEADER = 'id,name,jurisdiction,consentExpiresOn,teamId';
  const read = (...lines: string[]) =>
    readClientFile(
      lines.join('\n'),
      new Set(['team-north', 'team-south']),
      new Map([['client-01', 'team-north']]),
    );
  const wrongLines = (...lines: string[]) => read(...lines).errors.map((e) => e.line);

  it('takes good lines', () => {
    const { rows, errors } = read(HEADER, 'client-01,"Quay, Alder",DE,2028-12-31,team-north', '');
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      {
        id: 'client-01',
        name: 'Quay, Alder',
        jurisdiction: 'DE',
        consentExpiresOn: '2028-12-31',
        teamId: 'team-north',
      },
    ]);
  });

  it('finds every wrong line, once each', () => {
    const { errors } = read(
      HEADER,
      ',No id,DE,2028-12-31,team-north',
      'c-3,,DE,2028-12-31,team-north',
      'c-4,Name,de,2028-02-30,team-west',
      'c-5,Fine,DE,2028-12-31,team-north',
      'c-5,Same id,DE,2028-12-31,team-north',
      'client-01,Moved,DE,2028-12-31,team-south',
      'c-8,Too few,DE',
      'c-9,Not, quoted,DE,2028-12-31,team-north',
      'c-10,"Open,DE,2028-12-31,team-north',
      'c-11,Latin\uFFFD,DE,2028-12-31,team-north',
    );
    expect(errors.map((e) => e.line)).toEqual([2, 3, 4, 6, 7, 8, 9, 10, 11]);
    expect(errors[2]!.message).toMatch(/jurisdiction.*2028-02-30.*team-west/);
    expect(errors[3]!.message).toContain('line 5');
    expect(errors[4]!.message).toContain('cannot change teams');
  });

  it('wants the header, and still checks the lines below a wrong one', () => {
    expect(wrongLines('')).toEqual([1]);
    expect(wrongLines('id,name', 'c-1,Name,DE,2028-12-31,team-north', 'c-2')).toEqual([1, 3]);
    expect(
      wrongLines('name,id,jurisdiction,consentExpiresOn,teamId', 'N,c-1,DE,2028-12-31,team-north'),
    ).toEqual([1]);
  });

  it('takes semicolons, as Excel writes them in some countries', () => {
    const zurich = read(
      '\uFEFFid;name;jurisdiction;consentExpiresOn;teamId\r',
      'client-41;"Zürich Partner; Söhne AG";CH;2028-12-31;team-south\r',
      'client-42;Quay, Alder;DE;2028-12-31;team-north\r',
    );
    expect(zurich.errors).toEqual([]);
    expect(zurich.rows.map((r) => r.name)).toEqual(['Zürich Partner; Söhne AG', 'Quay, Alder']);
    expect(read(`"id";"name";"jurisdiction";"consentExpiresOn";"teamId"`).errors).toEqual([]);
    // With commas, a semicolon is a character like any other.
    expect(read(HEADER, 'c-1,A;B;C;D;E;F;G,DE,2028-12-31,team-north').rows[0]!.name).toBe(
      'A;B;C;D;E;F;G',
    );
  });

  it('names the wrong lines of a file with semicolons, and speaks of semicolons', () => {
    const { errors } = read(
      '',
      'id;name;jurisdiction;consentExpiresOn;team',
      'c-1;Fine;DE;2028-12-31;team-north',
      'c-2;A; B;DE;2028-12-31;team-north',
      'c-3,Commas,DE,2028-12-31,team-north',
    );
    expect(errors.map((e) => e.line)).toEqual([1, 4, 5]);
    expect(errors[0]!.message).toContain('id;name;jurisdiction;consentExpiresOn;teamId');
    expect(errors[1]!.message).toMatch(/6 fields .* contains a semicolon must be quoted/);
  });

  it('takes 1,000 clients and not one more', () => {
    const lines = (count: number) =>
      Array.from({ length: count }, (_, i) => `n-${i},Name,DE,2028-12-31,team-south`);
    expect(read(HEADER, ...lines(1000)).rows).toHaveLength(1000);
    expect(wrongLines(HEADER, ...lines(1002))).toEqual([1002]);
  });
});
