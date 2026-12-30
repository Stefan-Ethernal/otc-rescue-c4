import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { raw } from 'express';
import type { z } from 'zod';
import type { UserDto } from '../../shared/contract.js';
import { config } from '../config.js';
import { parseIsoTime } from '../domain/time.js';
import { ApiError } from './api-error.js';
import { isStorable } from './text.js';

/**
 * What the server knows about a request. Reading it can fail, but a failure is only answered once it is that check's
 * turn (signed in, role, body). So the middleware below keeps the raw values and the readers throw later.
 */
export interface AppRequest extends Request {
  now?: Date;
  user?: UserDto;
  sessionToken?: string;
  bodyError?: unknown;
}

const JSON_LIMIT = '100kb';
const CSV_LIMIT = '5mb';

/** Collects the body as bytes, whatever its type claims to be. */
export function collectBody(): RequestHandler {
  const json = raw({ type: () => true, limit: JSON_LIMIT });
  const csv = raw({ type: () => true, limit: CSV_LIMIT });
  return (request: AppRequest, response: Response, next: NextFunction) => {
    const collect = request.path.startsWith('/clients/import') ? csv : json;
    collect(request, response, (error?: unknown) => {
      request.bodyError = error;
      next();
    });
  };
}

/** The time of the request: now, or in tests what `X-As-Of` says. Everything that needs the time gets it from here. */
export function timeOf(request: AppRequest): Date {
  if (!request.now) {
    const header = config.testClock ? request.header('x-as-of') : undefined;
    const time = header === undefined ? new Date() : parseIsoTime(header);
    if (!time) {
      throw new ApiError('VALIDATION_ERROR', 'X-As-Of must be an ISO 8601 time with an offset.');
    }
    request.now = time;
  }
  return request.now;
}

export function bodyBytes(request: AppRequest): Buffer {
  if (request.bodyError) {
    const tooLarge = (request.bodyError as { type?: string }).type === 'entity.too.large';
    throw new ApiError(
      'VALIDATION_ERROR',
      tooLarge ? 'The body is too large.' : 'The body cannot be read.',
    );
  }
  return Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
}

function parse<T extends z.ZodType>(schema: T, value: unknown, what: string): z.output<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
  }));
  const text = problems.map((p) => (p.field ? `${p.field}: ${p.message}` : p.message)).join('; ');
  throw new ApiError('VALIDATION_ERROR', `The ${what} is not valid. ${text}`, { problems });
}

const requestOf = (context: ExecutionContext) => context.switchToHttp().getRequest<AppRequest>();

export const Now = createParamDecorator((_: unknown, context: ExecutionContext) =>
  timeOf(requestOf(context)),
);

export const CurrentUser = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const { user } = requestOf(context);
  if (!user) throw new Error('CurrentUser is used on a route that anyone may call.');
  return user;
});

/**
 * Wrapped, because Nest takes anything with a `transform` method, which Zod's schemas have, for a pipe. A property
 * named `schema` would mean something to Nest as well.
 */
interface Checked {
  checkedBy: z.ZodType;
}

/** The body as JSON, checked. No body at all counts as an empty object. */
export const JsonBody = (schema: z.ZodType) => jsonBody({ checkedBy: schema });
const jsonBody = createParamDecorator(({ checkedBy }: Checked, context: ExecutionContext) => {
  const text = bodyBytes(requestOf(context)).toString('utf8');
  let value: unknown;
  try {
    value = text === '' ? {} : JSON.parse(text);
  } catch {
    throw new ApiError('VALIDATION_ERROR', 'The body is not valid JSON.');
  }
  return parse(checkedBy, value, 'body');
});

export const TextBody = createParamDecorator((_: unknown, context: ExecutionContext) =>
  bodyBytes(requestOf(context)).toString('utf8'),
);

/** The query, checked. A parameter without a value (`?status=`) counts as missing. */
export const ValidQuery = (schema: z.ZodType) => validQuery({ checkedBy: schema });
const validQuery = createParamDecorator(({ checkedBy }: Checked, context: ExecutionContext) => {
  const given = Object.entries(requestOf(context).query).filter(([, value]) => value !== '');
  return parse(checkedBy, Object.fromEntries(given), 'query');
});

/** The `id` in the path. One that the database could not even store is unknown like any other. */
export const PathId = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const id = String(requestOf(context).params.id);
  return isStorable(id) ? id : '';
});
