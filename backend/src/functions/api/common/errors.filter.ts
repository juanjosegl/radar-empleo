import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';

const MESSAGES: Partial<Record<number, string>> = {
  [HttpStatus.NOT_FOUND]: 'Ruta no encontrada',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'El perfil es demasiado grande',
};

// Todas las respuestas de error tienen la forma { errors: string[] }, que es lo que muestra el panel.
@Catch()
export class ErrorsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Api');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    if (status >= 500) this.logger.error(exception instanceof Error ? exception.stack : exception);
    res.status(status).setHeader('cache-control', 'no-store').json({ errors: errorsOf(exception, status) });
  }
}

function errorsOf(exception: unknown, status: number): string[] {
  if (MESSAGES[status]) return [MESSAGES[status]];
  if (status >= 500) return ['Error interno, inténtalo de nuevo'];
  // El adaptador de Express envuelve el SyntaxError de body-parser en un BadRequestException.
  if (exception instanceof HttpException && exception.cause instanceof SyntaxError) return ['El cuerpo no es JSON válido'];
  const body = exception instanceof HttpException ? exception.getResponse() : undefined;
  if (typeof body === 'object' && body && 'errors' in body && Array.isArray(body.errors)) return body.errors;
  const message = typeof body === 'object' && body && 'message' in body ? body.message : (exception as Error)?.message;
  return Array.isArray(message) ? message.map(String) : [String(message ?? 'Solicitud inválida')];
}
