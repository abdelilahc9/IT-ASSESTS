import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

/**
 * Filtre d'erreurs global. Garantit qu'aucune stack trace, aucun détail
 * technique interne (ex: erreur Prisma, credentials, réponse Jira brute)
 * n'est jamais renvoyé au client. Les détails complets restent uniquement
 * dans les logs serveur.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const isHttpException = exception instanceof HttpException;
    const status = isHttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    const message = isHttpException ? exception.getResponse() : 'Une erreur interne est survenue.';

    if (!isHttpException) {
      this.logger.error(
        `Erreur non gérée sur ${request.method} ${request.url}: ${(exception as Error)?.message}`,
        (exception as Error)?.stack,
      );
    }

    response
      .status(status)
      .json(
        typeof message === 'string'
          ? { statusCode: status, message }
          : { statusCode: status, ...message },
      );
  }
}
