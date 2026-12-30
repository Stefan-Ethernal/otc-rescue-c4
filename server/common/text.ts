import { z } from 'zod';

/** Whether PostgreSQL can store the text: no NUL and no half of a surrogate pair. */
export function isStorable(text: string): boolean {
  return !text.includes('\0') && text.isWellFormed();
}

export const storableText = z
  .string('must be a text')
  .refine(isStorable, 'contains characters that are not allowed');
