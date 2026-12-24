import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { DocumentStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_PROVIDER, IStorageProvider } from '../storage/storage-provider.interface';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/audit-action.enum';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { detectMimeTypeFromContent, fileExtensionForMimeType } from '../common/file-type.util';

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 Mo

/**
 * Gère l'upload des documents signés (scan papier). Le PDF original généré
 * par l'application n'est JAMAIS écrasé : chaque upload crée une nouvelle
 * ligne SignedFile, append-only.
 */
@Injectable()
export class SignedFilesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_PROVIDER) private readonly storageProvider: IStorageProvider,
    private readonly auditService: AuditService,
  ) {}

  async upload(
    documentId: string,
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number },
    user: AuthenticatedUser,
  ) {
    const document = await this.prisma.document.findUnique({ where: { id: documentId } });
    if (!document) {
      throw new NotFoundException('Document introuvable.');
    }

    if (
      document.status === DocumentStatus.CANCELLED ||
      document.status === DocumentStatus.ARCHIVED
    ) {
      throw new ConflictException(
        "Impossible d'ajouter un document signé sur un document annulé ou déjà archivé.",
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException('Fichier trop volumineux (15 Mo maximum).');
    }

    const detectedMime = detectMimeTypeFromContent(file.buffer);
    if (!detectedMime) {
      throw new BadRequestException(
        'Type de fichier non autorisé. Formats acceptés : PDF, JPG, PNG.',
      );
    }

    const checksum = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const extension = fileExtensionForMimeType(detectedMime);

    // Nom de fichier renommé de façon sécurisée : jamais le nom fourni par
    // l'utilisateur, pour éviter toute injection de chemin ou collision.
    const safeFileName = `${document.reference}-signed-${Date.now()}-${crypto
      .randomBytes(4)
      .toString('hex')}.${extension}`;

    const year = document.operationDate.getFullYear();
    const relativePath = `${year}/signed/${document.reference}/${safeFileName}`;

    const stored = await this.storageProvider.save({ relativePath, content: file.buffer });

    const signedFile = await this.prisma.$transaction(async (tx) => {
      const created = await tx.signedFile.create({
        data: {
          documentId: document.id,
          storagePath: stored.storagePath,
          originalFileName: file.originalname,
          mimeType: detectedMime,
          sizeBytes: file.size,
          checksumSha256: checksum,
          uploadedById: user.userId,
        },
      });

      if (document.status !== DocumentStatus.SIGNED) {
        await tx.document.update({
          where: { id: document.id },
          data: { status: DocumentStatus.SIGNED, signedAt: new Date() },
        });
        await tx.documentStatusHistory.create({
          data: {
            documentId: document.id,
            fromStatus: document.status,
            toStatus: DocumentStatus.SIGNED,
            changedById: user.userId,
          },
        });
      }

      return created;
    });

    await this.auditService.record({
      userId: user.userId,
      action: AuditAction.UPLOAD_SIGNED_DOCUMENT,
      entityType: 'Document',
      entityId: document.id,
      metadata: { signedFileId: signedFile.id, checksum },
    });

    return signedFile;
  }
}
