import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { DocumentFileSource, DocumentFileType, DocumentStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_PROVIDER, IStorageProvider } from '../storage/storage-provider.interface';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/audit-action.enum';
import { MobileUploadTokenService } from './mobile-upload-token.service';
import { ImageToPdfService } from '../pdf/image-to-pdf.service';
import { detectMimeTypeFromContent } from '../common/file-type.util';

export interface MobileUploadFile {
  buffer: Buffer;
  originalname: string;
  size: number;
}

/**
 * Traite l'envoi effectif depuis la page mobile : soit un unique PDF déjà
 * assemblé, soit une ou plusieurs photos (JPEG/PNG) qui seront convertie(s)
 * en un unique PDF signé (<REFERENCE>_SIGNED.pdf).
 *
 * Le technicien mobile n'a jamais à choisir le document ou le nom de
 * fichier : le token valide en amont détermine entièrement le document
 * cible.
 */
@Injectable()
export class MobileUploadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly tokenService: MobileUploadTokenService,
    private readonly imageToPdfService: ImageToPdfService,
    private readonly auditService: AuditService,
    @Inject(STORAGE_PROVIDER) private readonly storageProvider: IStorageProvider,
  ) {}

  async getUploadContext(token: string) {
    const { documentId } = await this.tokenService.validateToken(token);
    const document = await this.prisma.document.findUniqueOrThrow({ where: { id: documentId } });
    return {
      reference: document.reference,
      type: document.type,
      status: document.status,
    };
  }

  async submit(
    token: string,
    files: MobileUploadFile[],
    metadata: { signerName: string; signerRole?: string; signatureDate: string },
  ): Promise<{ reference: string }> {
    if (files.length === 0) {
      throw new BadRequestException('Aucun fichier reçu.');
    }
    if (!metadata.signerName?.trim() || !metadata.signatureDate || Number.isNaN(Date.parse(metadata.signatureDate))) {
      throw new BadRequestException('Le nom du signataire et la date de signature sont obligatoires.');
    }

    const maxSizeMb = this.configService.get<number>('MOBILE_UPLOAD_MAX_FILE_SIZE_MB', 20);
    const maxSizeBytes = maxSizeMb * 1024 * 1024;

    for (const file of files) {
      if (file.size === 0) {
        throw new BadRequestException('Un des fichiers envoyés est vide.');
      }
      if (file.size > maxSizeBytes) {
        throw new BadRequestException(
          `Fichier trop volumineux (${maxSizeMb} Mo maximum par fichier).`,
        );
      }
    }

    // Validation du token juste avant traitement (double vérification : une
    // première fois pour afficher la page, une seconde ici pour éviter tout
    // TOCTOU entre l'affichage et l'envoi effectif).
    const { tokenId, documentId } = await this.tokenService.validateToken(token);
    const document = await this.prisma.document.findUniqueOrThrow({ where: { id: documentId } });
    if (
      document.status !== DocumentStatus.GENERATED &&
      document.status !== DocumentStatus.PRINTED &&
      document.status !== DocumentStatus.WAITING_SIGNATURE &&
      document.status !== DocumentStatus.SIGNED
    ) {
      throw new BadRequestException('Le scan ne peut être ajouté que sur un document généré.');
    }

    const detectedTypes = files.map((file) => ({
      file,
      mime: detectMimeTypeFromContent(file.buffer),
    }));

    if (detectedTypes.some((entry) => entry.mime === null)) {
      throw new BadRequestException(
        "Un des fichiers envoyés n'est pas dans un format autorisé (PDF, JPG, PNG).",
      );
    }

    let pdfBuffer: Buffer;

    if (detectedTypes.length === 1 && detectedTypes[0].mime === 'application/pdf') {
      pdfBuffer = detectedTypes[0].file.buffer;
    } else if (detectedTypes.some((entry) => entry.mime === 'application/pdf')) {
      // Mélange PDF + images non géré en V1 : cas ambigu, on demande à
      // l'utilisateur de renvoyer soit un seul PDF, soit uniquement des
      // photos.
      throw new BadRequestException(
        'Veuillez envoyer soit un seul fichier PDF, soit une ou plusieurs photos (pas les deux).',
      );
    } else {
      try {
        pdfBuffer = await this.imageToPdfService.convertImagesToPdf(
          detectedTypes.map((entry) => ({
            buffer: entry.file.buffer,
            mimeType: entry.mime as 'image/jpeg' | 'image/png',
          })),
        );
      } catch (error) {
        throw new BadRequestException(
          (error as Error).message || 'Impossible de générer le PDF à partir des images envoyées.',
        );
      }
    }

    // Consommation du token : atomique, échoue si déjà utilisé
    // concurremment (protection contre le double envoi depuis la même
    // page mobile, par exemple double-tap sur "Envoyer").
    await this.tokenService.consumeToken(tokenId);

    const checksum = crypto.createHash('sha256').update(pdfBuffer).digest('hex');
    const year = document.operationDate.getFullYear();
    const fileName = `${document.reference}_SIGNED.pdf`;
    const relativePath = `${year}/signed/${document.reference}/mobile-${Date.now()}-${crypto
      .randomBytes(4)
      .toString('hex')}.pdf`;

    const stored = await this.storageProvider.save({ relativePath, content: pdfBuffer });

    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.document.updateMany({
        where: { id: document.id, status: document.status },
        data: { status: DocumentStatus.SIGNED, signedAt: document.signedAt ?? new Date() },
      });
      if (changed.count !== 1) {
        throw new BadRequestException('Le statut du document a changé. Actualisez puis réessayez.');
      }

      const documentFile = await tx.documentFile.create({
        data: {
          documentId: document.id,
          type: DocumentFileType.SIGNED_DOCUMENT,
          source: DocumentFileSource.MOBILE_UPLOAD,
          storagePath: stored.storagePath,
          originalFileName: fileName,
          mimeType: 'application/pdf',
          sizeBytes: pdfBuffer.length,
          checksumSha256: checksum,
          signerName: metadata.signerName.trim(),
          signerRole: metadata.signerRole?.trim() || null,
          signatureDate: new Date(metadata.signatureDate),
        },
      });

      if (document.status !== DocumentStatus.SIGNED) {
        await tx.documentStatusHistory.create({
          data: {
            documentId: document.id,
            fromStatus: document.status,
            toStatus: DocumentStatus.SIGNED,
            changedById: document.createdById,
            note: 'Reçu via scan smartphone (mobile upload).',
          },
        });
      }

      return documentFile;
    });

    await this.auditService.record({
      action: AuditAction.MOBILE_UPLOAD_RECEIVED,
      entityType: 'Document',
      entityId: document.id,
      metadata: { checksum, fileCount: files.length },
    });
    await this.auditService.record({
      action: AuditAction.DOCUMENT_MARKED_SIGNED,
      entityType: 'Document',
      entityId: document.id,
      metadata: { source: 'MOBILE_UPLOAD' },
    });

    return { reference: document.reference };
  }
}
