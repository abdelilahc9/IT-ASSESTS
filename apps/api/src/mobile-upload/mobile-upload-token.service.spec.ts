import { GoneException, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import { MobileUploadTokenService } from './mobile-upload-token.service';
import { DocumentStatus } from '@prisma/client';

function hashOf(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

describe('MobileUploadTokenService', () => {
  let service: MobileUploadTokenService;
  let prisma: any;
  let configService: any;
  let auditService: any;

  const baseDocument = { id: 'doc-1', status: DocumentStatus.WAITING_SIGNATURE };

  beforeEach(() => {
    prisma = {
      document: { findUnique: jest.fn().mockResolvedValue(baseDocument) },
      mobileUploadToken: {
        create: jest.fn().mockResolvedValue({}),
        findUnique: jest.fn(),
        updateMany: jest.fn(),
      },
    };
    configService = { get: jest.fn().mockReturnValue(20) };
    auditService = { record: jest.fn() };
    service = new MobileUploadTokenService(prisma, configService, auditService);
  });

  describe('createToken', () => {
    it('génère un token aléatoire et stocke uniquement son hash (jamais le token en clair)', async () => {
      const { token, expiresAt } = await service.createToken('doc-1', 'user-1');

      expect(token).toHaveLength(43); // 32 bytes en base64url, sans padding
      expect(prisma.mobileUploadToken.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          documentId: 'doc-1',
          tokenHash: hashOf(token),
          createdById: 'user-1',
        }),
      });
      expect(expiresAt.getTime()).toBeGreaterThan(Date.now());
    });

    it('refuse de créer un lien pour un document introuvable', async () => {
      prisma.document.findUnique.mockResolvedValue(null);
      await expect(service.createToken('unknown', 'user-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('refuse de créer un lien pour un document déjà archivé', async () => {
      prisma.document.findUnique.mockResolvedValue({
        id: 'doc-1',
        status: DocumentStatus.ARCHIVED,
      });
      await expect(service.createToken('doc-1', 'user-1')).rejects.toBeInstanceOf(GoneException);
    });
  });

  describe('validateToken', () => {
    it('valide un token existant, non expiré et non utilisé', async () => {
      prisma.mobileUploadToken.findUnique.mockResolvedValue({
        id: 'token-1',
        documentId: 'doc-1',
        usedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      });

      const result = await service.validateToken('some-clear-token');
      expect(result).toEqual({ tokenId: 'token-1', documentId: 'doc-1' });
    });

    it('rejette un token inconnu', async () => {
      prisma.mobileUploadToken.findUnique.mockResolvedValue(null);
      await expect(service.validateToken('inconnu')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejette un token déjà utilisé', async () => {
      prisma.mobileUploadToken.findUnique.mockResolvedValue({
        id: 'token-1',
        documentId: 'doc-1',
        usedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      });
      await expect(service.validateToken('deja-utilise')).rejects.toBeInstanceOf(GoneException);
    });

    it('rejette un token expiré', async () => {
      prisma.mobileUploadToken.findUnique.mockResolvedValue({
        id: 'token-1',
        documentId: 'doc-1',
        usedAt: null,
        expiresAt: new Date(Date.now() - 1000),
      });
      await expect(service.validateToken('expire')).rejects.toBeInstanceOf(GoneException);
    });
  });

  describe('consumeToken (one-time-use)', () => {
    it('consomme le token avec succès quand il est encore valide (count=1)', async () => {
      prisma.mobileUploadToken.updateMany.mockResolvedValue({ count: 1 });
      await expect(service.consumeToken('token-1')).resolves.toBeUndefined();
      expect(prisma.mobileUploadToken.updateMany).toHaveBeenCalledWith({
        where: { id: 'token-1', usedAt: null },
        data: { usedAt: expect.any(Date) },
      });
    });

    it('échoue si le token a déjà été consommé entre-temps (count=0, protection concurrence)', async () => {
      prisma.mobileUploadToken.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.consumeToken('token-1')).rejects.toBeInstanceOf(GoneException);
    });
  });
});
