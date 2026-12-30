import { describe, expect, it } from 'vitest';
import { searchKey } from '../../shared/search';

describe('the text that searches compare', () => {
  it.each([
    ['Café Zoë', 'cafe zoe'],
    ['Cafe\u0301', 'cafe'],
    ['MÜLLER & Söhne', 'muller & sohne'],
    ['Straße STRAẞE', 'strasse strasse'],
    ['Łódź Ørsted Æther Œuvre', 'lodz orsted aether oeuvre'],
    ['ΟΔΟΣ οδος', 'οδοσ οδοσ'],
    ['100%_\\', '100%_\\'],
    ['東京ガ', '東京ガ'.normalize('NFD')],
  ])('makes %j into %j', (text, key) => expect(searchKey(text)).toBe(key));
});
