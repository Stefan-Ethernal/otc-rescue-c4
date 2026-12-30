import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiError } from './api-error.js';

/** Gives every error the shape of the contract. What nobody expected is logged and answered without its details. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Error');

  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const apiError = this.toApiError(error);
    if (response.headersSent) {
      response.end();
      return;
    }
    response.status(apiError.getStatus()).json(apiError.getResponse());
  }

  private toApiError(error: unknown): ApiError {
    if (error instanceof ApiError) return error;
    if (error instanceof HttpException && error.getStatus() === 404) {
      return new ApiError('NOT_FOUND', 'There is nothing at this address.');
    }
    if (error instanceof URIError || (error instanceof HttpException && error.getStatus() < 500)) {
      return new ApiError('VALIDATION_ERROR', 'The request cannot be read.');
    }
    this.logger.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
    return new ApiError('INTERNAL_ERROR', 'Something went wrong on our side. Please try again.');
  }
}
