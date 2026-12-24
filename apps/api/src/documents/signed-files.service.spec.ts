import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { SignedFilesService } from './signed-files.service';
import { DocumentStatus } from '@prisma/client';

describe('SignedFilesService', () => {
  let service: SignedFilesService;
  let prisma: any;
  let storageProvider: any;
  let auditService: any;

  const baseDocument = {
    id: 'doc-1',
    reference: 'AFF-2026-000001',
    status: DocumentStatus.GENERATED,
    operationDate: new Date('2026-04-14'),
  };

  const user = {
    userId: 'user-1',
    email: 'a@a.com',
    displayName: 'Agent',
    role: 'IT_AGENT',
  } as any;

  beforeEach(() => {
    prisma = {
      document: { findUnique: jest.fn().mockResolvedValue(baseDocument) },
      $transaction: jest.fn(async (cb) =>
        cb({
          signedFile: { create: jest.fn().mockResolvedValue({ id: 'signed-1' }) },
          document: { update: jest.fn() },
          documentStatusHistory: { create: jest.fn() },
        }),
      ),
    };
    storageProvider = { save: jest.fn().mockResolvedValue({ storagePath: 'path/to/file.pdf' }) };
    auditService = { record: jest.fn() };
    service = new SignedFilesService(prisma, storageProvider, auditService);
  });

  it('accepte un PDF valide (magic bytes %PDF)', async () => {
    const buffer = Buffer.concat([Buffer.from('%PDF-1.4'), Buffer.alloc(20)]);
    await expect(
      service.upload(
        'doc-1',
        { buffer, originalname: 'scan.pdf', mimetype: 'application/pdf', size: buffer.length },
        user,
      ),
    ).resolves.toEqual({ id: 'signed-1' });
    expect(storageProvider.save).toHaveBeenCalled();
  });

  it('rejette un fichier dont le contenu ne correspond à aucun type autorisé', async () => {
    const buffer = Buffer.from('ceci est un texte brut, pas un fichier binaire valide');
    await expect(
      service.upload(
        'doc-1',
        { buffer, originalname: 'fake.pdf', mimetype: 'application/pdf', size: buffer.length },
        user,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejette un exécutable renommé en .pdf (vérification par contenu réel)', async () => {
    // En-tête MZ typique d'un exécutable Windows, extension trompeuse.
    const buffer = Buffer.concat([Buffer.from([0x4d, 0x5a]), Buffer.alloc(30)]);
    await expect(
      service.upload(
        'doc-1',
        { buffer, originalname: 'malware.pdf', mimetype: 'application/pdf', size: buffer.length },
        user,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejette un fichier trop volumineux', async () => {
    const buffer = Buffer.concat([Buffer.from('%PDF-1.4'), Buffer.alloc(20)]);
    await expect(
      service.upload(
        'doc-1',
        { buffer, originalname: 'scan.pdf', mimetype: 'application/pdf', size: 16 * 1024 * 1024 },
        user,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("lève NotFoundException si le document n'existe pas", async () => {
    prisma.document.findUnique.mockResolvedValue(null);
    const buffer = Buffer.concat([Buffer.from('%PDF-1.4'), Buffer.alloc(20)]);
    await expect(
      service.upload(
        'unknown-doc',
        { buffer, originalname: 'scan.pdf', mimetype: 'application/pdf', size: buffer.length },
        user,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('refuse un upload sur un document déjà archivé', async () => {
    prisma.document.findUnique.mockResolvedValue({
      ...baseDocument,
      status: DocumentStatus.ARCHIVED,
    });
    const buffer = Buffer.concat([Buffer.from('%PDF-1.4'), Buffer.alloc(20)]);
    await expect(
      service.upload(
        'doc-1',
        { buffer, originalname: 'scan.pdf', mimetype: 'application/pdf', size: buffer.length },
        user,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
