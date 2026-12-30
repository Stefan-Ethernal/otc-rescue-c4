/** Letters that Unicode does not take apart into a plain letter and a mark, as people type them without the keyboard for it. */
const PLAIN: Record<string, string> = {
  ø: 'o',
  ł: 'l',
  đ: 'd',
  ð: 'd',
  ħ: 'h',
  æ: 'ae',
  œ: 'oe',
  þ: 'th',
  ς: 'σ',
};

/**
 * A text as the searches compare it, in the server and on the screens: without upper case and accents, so that
 * `cafe zoe` finds `Café Zoë`. Through upper case, because that makes `SS` of `ß`.
 */
export function searchKey(text: string): string {
  return text
    .toLowerCase()
    .toUpperCase()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[øłđðħæœþς]/g, (letter) => PLAIN[letter]!);
}
