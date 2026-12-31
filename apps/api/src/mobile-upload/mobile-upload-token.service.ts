import { GoneException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { DocumentStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/audit-action.enum';

const TOKEN_BYTES = 32; // 256 bits d'entropie, cryptographiquement aléatoire

/**
 * Gère les liens/QR codes temporaires permettant à un technicien de scanner
 * la copie IT signée depuis son smartphone.
 *
 * Séparé du qrToken de consultation (Document.qrToken) : ce token a un
 * usage totalement différent (autoriser un UPLOAD, pas une lecture), une
 * durée de vie courte, et est à usage unique. Le token en clair n'est
 * JAMAIS persisté : seul son hash SHA-256 est stocké, comme pour un mot de
 * passe. Le token ne peut donc pas être reconstitué à partir de la base en
 * cas de fuite de la base de données.
 */
@Injectable()
export class MobileUploadTokenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {}

  private hash(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  /**
   * Crée un nouveau token pour un document et retourne le token en clair
   * (à encoder dans le QR code / l'URL communiquée au technicien). Le
   * document doit être en attente de signature pour qu'un lien soit créé.
   */
  async createToken(
    documentId: string,
    createdById: string,
  ): Promise<{ token: string; expiresAt: Date }> {
    const document = await this.prisma.document.findUnique({ where: { id: documentId } });
    if (!document) {
      throw new NotFoundException('Document introuvable.');
    }
    if (
      document.status === DocumentStatus.ARCHIVED ||
      document.status === DocumentStatus.CANCELLED
    ) {
      throw new GoneException(
        'Impossible de créer un lien de scan pour un document archivé ou annulé.',
      );
    }
    if (document.status !== DocumentStatus.WAITING_SIGNATURE) {
      throw new GoneException(
        'Le document doit être en attente de signature avant de créer un lien de scan.',
      );
    }

    const token = crypto.randomBytes(TOKEN_BYTES).toString('base64url');
    const tokenHash = this.hash(token);

    const ttlMinutes = this.configService.get<number>('MOBILE_UPLOAD_TOKEN_TTL_MINUTES', 20);
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

    await this.prisma.mobileUploadToken.create({
      data: {
        documentId,
        tokenHash,
        expiresAt,
        createdById,
      },
    });

    await this.auditService.record({
      userId: createdById,
      action: AuditAction.MOBILE_UPLOAD_LINK_CREATED,
      entityType: 'Document',
      entityId: documentId,
      metadata: { expiresAt: expiresAt.toISOString() },
    });

    return { token, expiresAt };
  }

  /**
   * Valide un token présenté par la page mobile : doit exister, ne pas être
   * expiré, ne pas avoir déjà été utilisé. Ne consomme pas encore le token
   * (utilisé pour afficher la page mobile avant l'envoi effectif).
   */
  async validateToken(token: string): Promise<{ tokenId: string; documentId: string }> {
    const tokenHash = this.hash(token);
    const record = await this.prisma.mobileUploadToken.findUnique({ where: { tokenHash } });

    if (!record) {
      throw new NotFoundException('Lien de scan invalide.');
    }
    if (record.usedAt) {
      throw new GoneException('Ce lien de scan a déjà été utilisé.');
    }
    if (record.expiresAt.getTime() < Date.now()) {
      throw new GoneException('Ce lien de scan a expiré.');
    }

    return { tokenId: record.id, documentId: record.documentId };
  }

  /**
   * Marque le token comme utilisé, de façon atomique : deux requêtes
   * concurrentes utilisant le même token ne doivent jamais réussir toutes
   * les deux (protection one-time-use réelle, pas seulement logique).
   */
  async consumeToken(tokenId: string): Promise<void> {
    const result = await this.prisma.mobileUploadToken.updateMany({
      where: { id: tokenId, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (result.count === 0) {
      throw new GoneException('Ce lien de scan a déjà été utilisé.');
    }
  }
}
