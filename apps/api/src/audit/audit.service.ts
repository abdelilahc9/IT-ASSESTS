import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditAction } from './audit-action.enum';

export interface RecordAuditEntryInput {
  userId?: string | null;
  action: AuditAction;
  entityType?: string;
  entityId?: string;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Service d'écriture des logs d'audit.
 *
 * Cette table est append-only par conception : aucune méthode update/delete
 * n'est exposée ici, et aucun controller de l'application n'expose de route
 * permettant de modifier ou supprimer un AuditLog, même pour un ADMIN.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(entry: RecordAuditEntryInput): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          userId: entry.userId ?? null,
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId,
          ipAddress: entry.ipAddress,
          userAgent: entry.userAgent,
          metadata: entry.metadata as never,
        },
      });
    } catch (error) {
      // L'échec d'écriture d'un audit log ne doit jamais faire échouer
      // l'action métier elle-même, mais doit être visible dans les logs
      // applicatifs.
      this.logger.error(
        `Échec d'écriture de l'audit log (action=${entry.action}): ${(error as Error).message}`,
      );
    }
  }
}
