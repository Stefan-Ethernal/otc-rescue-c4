import { HttpException } from '@nestjs/common';
import type { ErrorBody, ErrorCode } from '../../shared/contract.js';

const STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  NOT_SIGNED_IN: 401,
  WRONG_CREDENTIALS: 401,
  FORBIDDEN: 403,
  OWN_CASE: 403,
  NOT_FOUND: 404,
  INVALID_STATE: 409,
  ALREADY_APPROVED: 409,
  ALREADY_OWNER: 409,
  CONSENT_EXPIRED: 422,
  DESK_INELIGIBLE: 422,
  SETTLEMENT_TOO_LARGE: 422,
  HAS_APPROVED: 422,
  IMPORT_INVALID: 422,
  TOO_MANY_ATTEMPTS: 429,
  INTERNAL_ERROR: 500,
};

/** An error of the contract. The code decides the status; the message is for a person. */
export class ApiError extends HttpException {
  constructor(code: ErrorCode, message: string, details?: unknown) {
    const body: ErrorBody = { code, message, ...(details === undefined ? {} : { details }) };
    super(body, STATUS[code]);
  }
}
