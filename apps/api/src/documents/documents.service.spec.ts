import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DocumentsService } from './documents.service';
import { DocumentStatus, DocumentType } from '@prisma/client';
import { DEFAULT_COMPANY_IDENTITY } from '../pdf/templates/company-identity';

/**
 * Ces tests vérifient en priorité le changement central de cette version :
 * Les opérations standards conservent les snapshots fournis par le wizard ;
 * l'offboarding vérifie spécifiquement l'exhaustivité auprès du provider Jira.
 */
describe('DocumentsService', () => {
  let service: DocumentsService;
  let prisma: any;
  let numberingService: any;
  let pdfService: any;
  let qrCodeService: any;
  let auditService: any;
  let settingsService: any;
  let storageProvider: any;
  let jiraService: any;

  const user = {
    userId: 'user-1',
    email: 'a@a.com',
    displayName: 'Agent IT',
    role: 'IT_AGENT',
  } as any;

  const createdDocument = {
    id: 'doc-1',
    reference: 'AFF-2026-000001',
    type: DocumentType.AFFECTATION,
    status: DocumentStatus.DRAFT,
    pdfGenerationStatus: 'READY',
    employeeNameSnapshot: 'DUPONT Jean',
    employeeEmailSnapshot: null,
    employeeNumberSnapshot: null,
    employeeDepartmentSnapshot: null,
    employeeJobTitleSnapshot: null,
    employeeSiteSnapshot: null,
    technicianNameSnapshot: 'Agent IT',
    comments: null,
    replacementReason: null,
    isOffboarding: false,
    operationDate: new Date('2026-01-01'),
    qrToken: 'qr-token-1',
    items: [],
  };

  beforeEach(() => {
    prisma = {
      document: {
        create: jest.fn().mockResolvedValue(createdDocument),
        findUnique: jest.fn().mockResolvedValue(null), // pas d'idempotencyKey existant par défaut
        findUniqueOrThrow: jest.fn().mockResolvedValue({ ...createdDocument, items: [] }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      documentReminder: {
        create: jest.fn().mockResolvedValue({
          id: 'reminder-1',
          note: 'Relance effectuée.',
          createdAt: new Date(),
          createdBy: { displayName: user.displayName },
        }),
      },
      documentItem: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn(async (cb) =>
        cb({
          document: {
            update: jest.fn(),
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
            findUniqueOrThrow: jest.fn().mockResolvedValue(createdDocument),
          },
          documentFile: { create: jest.fn() },
          documentStatusHistory: { create: jest.fn() },
        }),
      ),
    };
    numberingService = {
      generateNextReference: jest.fn().mockResolvedValue('AFF-2026-000001'),
    };
    pdfService = { renderHtmlToPdf: jest.fn().mockResolvedValue(Buffer.from('%PDF-fake')) };
    qrCodeService = { generateDataUrl: jest.fn().mockResolvedValue('data:image/png;base64,xyz') };
    auditService = { record: jest.fn() };
    settingsService = {
      getText: jest.fn().mockResolvedValue('Texte par défaut.'),
      // L'identité société est désormais lue en base et injectée dans les
      // templates au lieu d'être importée statiquement.
      getCompanyIdentity: jest.fn().mockResolvedValue(DEFAULT_COMPANY_IDENTITY),
    };
    storageProvider = { save: jest.fn().mockResolvedValue({ storagePath: 'path/AFF.pdf' }) };
    jiraService = {
      searchEmployees: jest.fn().mockResolvedValue([
        { jiraAccountId: 'jira-employee-1', email: 'alice@example.com' },
      ]),
      getAssetsByEmployee: jest.fn().mockResolvedValue([{ jiraAssetId: 'asset-1' }]),
    };

    service = new DocumentsService(
      prisma,
      jiraService,
      numberingService,
      pdfService,
      qrCodeService,
      auditService,
      settingsService,
      storageProvider,
      { getLogoDataUrl: jest.fn().mockResolvedValue(null) } as any,
    );

    // getByIdOrThrow relit le document en base à la fin de la création :
    // on le fait pointer vers le même document créé.
    prisma.document.findUnique = jest.fn().mockImplementation(({ where }: any) => {
      if (where?.idempotencyKey) return Promise.resolve(null);
      if (where?.id)
        return Promise.resolve({
          ...createdDocument,
          items: [],
          signedFiles: [],
          files: [],
          statusHistory: [],
        });
      return Promise.resolve(null);
    });
  });

  it('crée une affectation à partir des snapshots saisis sans consulter Jira', async () => {
    const dto = {
      employee: { lastName: 'Dupont', firstName: 'Jean' },
      operationDate: '2026-01-01',
      items: [{ materialType: 'Laptop', serialNumber: 'SN-001' }],
    } as any;

    const result = await service.createAffectation(dto, user);

    expect(result).toBeDefined();
    expect(numberingService.generateNextReference).toHaveBeenCalledWith(DocumentType.AFFECTATION);
    expect(prisma.document.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: DocumentType.AFFECTATION,
          employeeNameSnapshot: 'DUPONT Jean',
        }),
      }),
    );
    expect(jiraService.searchEmployees).not.toHaveBeenCalled();
  });

  it('retourne le document existant sans recréer de doublon si idempotencyKey déjà utilisée', async () => {
    const existing = {
      ...createdDocument,
      status: DocumentStatus.GENERATED,
      pdfGenerationStatus: 'READY',
    };
    prisma.document.findUnique = jest.fn().mockResolvedValue(existing);

    const dto = {
      employee: { lastName: 'Dupont', firstName: 'Jean' },
      operationDate: '2026-01-01',
      items: [{ materialType: 'Laptop', serialNumber: 'SN-001' }],
    } as any;

    const result = await service.createAffectation(dto, user, 'idem-key-123');

    expect(result).toEqual(existing);
    expect(prisma.document.create).not.toHaveBeenCalled();
  });

  it('reprend un PDF échoué lors de la resoumission avec la même clé idempotente', async () => {
    const failedDraft = {
      ...createdDocument,
      status: DocumentStatus.DRAFT,
      pdfGenerationStatus: 'FAILED',
      updatedAt: new Date(),
    };
    prisma.document.findUnique = jest.fn().mockResolvedValue(failedDraft);
    prisma.document.findUniqueOrThrow.mockResolvedValue(failedDraft);

    await service.createAffectation(
      {
        employee: { lastName: 'Dupont', firstName: 'Jean' },
        operationDate: '2026-01-01',
        items: [{ materialType: 'Laptop', serialNumber: 'SN-001' }],
      } as any,
      user,
      'retry-key',
    );

    expect(prisma.document.create).not.toHaveBeenCalled();
    expect(prisma.document.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 'doc-1', status: DocumentStatus.DRAFT }),
        data: expect.objectContaining({ pdfGenerationStatus: 'GENERATING' }),
      }),
    );
    expect(pdfService.renderHtmlToPdf).toHaveBeenCalled();
  });

  it('exige un motif pour une exception d’offboarding avant de créer le document', async () => {
    await expect(
      service.createDecharge(
        {
          employee: {
            externalId: 'entra-alice',
            lastName: 'Martin',
            firstName: 'Alice',
            email: 'alice@example.com',
          },
          operationDate: '2026-02-01',
          isOffboarding: true,
          items: [
            {
              materialType: 'Laptop',
              serialNumber: 'SN-002',
              jiraAssetId: 'asset-1',
              returnDisposition: 'NOT_RETURNED',
            },
          ],
        } as any,
        user,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.document.create).not.toHaveBeenCalled();
  });

  it('refuse un offboarding dont la checklist omet un équipement Jira attribué', async () => {
    jiraService.getAssetsByEmployee.mockResolvedValue([
      { jiraAssetId: 'asset-1' },
      { jiraAssetId: 'asset-2' },
    ]);

    await expect(
      service.createDecharge(
        {
          employee: {
            externalId: 'entra-alice',
            lastName: 'Martin',
            firstName: 'Alice',
            email: 'alice@example.com',
          },
          operationDate: '2026-02-01',
          isOffboarding: true,
          items: [
            {
              materialType: 'Laptop',
              serialNumber: 'SN-002',
              jiraAssetId: 'asset-1',
              returnCondition: 'BON_ETAT',
              returnDisposition: 'RETURNED',
            },
          ],
        } as any,
        user,
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(prisma.document.create).not.toHaveBeenCalled();
  });

  it('permet la checklist complète lorsque Jira confirme le rattachement utilisateur', async () => {
    jiraService.getAssetsByEmployee.mockResolvedValue([{ jiraAssetId: 'asset-1' }]);

    await service.createDecharge(
      {
        employee: {
          externalId: 'entra-alice',
          lastName: 'Martin',
          firstName: 'Alice',
          email: 'alice@example.com',
        },
        operationDate: '2026-02-01',
        isOffboarding: true,
        items: [
          {
            materialType: 'Laptop',
            serialNumber: 'SN-002',
            jiraAssetId: 'asset-1',
            returnCondition: 'BON_ETAT',
            returnDisposition: 'RETURNED',
          },
        ],
      } as any,
      user,
    );

    expect(jiraService.searchEmployees).toHaveBeenCalledWith('alice@example.com', user.userId);
    expect(jiraService.getAssetsByEmployee).toHaveBeenCalledWith('jira-employee-1', user.userId);
    expect(prisma.document.create).toHaveBeenCalled();
  });

  it('marque isOffboarding=true sur une décharge quand demandé, tout en restant de type DECHARGE', async () => {
    const dto = {
      employee: {
        externalId: 'entra-alice',
        lastName: 'Martin',
        firstName: 'Alice',
        email: 'alice@example.com',
      },
      operationDate: '2026-02-01',
      isOffboarding: true,
      items: [{
        materialType: 'Laptop',
        serialNumber: 'SN-002',
        jiraAssetId: 'asset-1',
        returnCondition: 'BON_ETAT',
        returnDisposition: 'RETURNED',
      }],
    } as any;

    numberingService.generateNextReference.mockResolvedValue('DECH-2026-000001');

    await service.createDecharge(dto, user);

    expect(prisma.document.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: DocumentType.DECHARGE,
          isOffboarding: true,
        }),
      }),
    );
  });

  it("lève NotFoundException lors de l'accès à un document inexistant", async () => {
    prisma.document.findUnique = jest.fn().mockResolvedValue(null);
    await expect(service.getByIdOrThrow('unknown-id', user)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('refuse une transition vers WAITING_SIGNATURE depuis un statut terminal', async () => {
    prisma.document.findUnique.mockResolvedValue({
      ...createdDocument,
      status: DocumentStatus.CANCELLED,
      items: [],
      signedFiles: [],
      files: [],
      reminders: [],
      statusHistory: [],
    });

    await expect(service.markWaitingSignature('doc-1', user)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('protège les transitions concurrentes avec une mise à jour compare-and-set', async () => {
    prisma.document.findUnique.mockResolvedValue({
      ...createdDocument,
      status: DocumentStatus.GENERATED,
      items: [],
      signedFiles: [],
      files: [],
      reminders: [],
      statusHistory: [],
    });
    prisma.$transaction = jest.fn(async (cb) =>
      cb({
        document: {
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          findUniqueOrThrow: jest.fn(),
        },
        documentStatusHistory: { create: jest.fn() },
      }),
    );

    await expect(service.markWaitingSignature('doc-1', user)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('n’autorise pas l’archivage d’un offboarding avant approbation des exceptions', async () => {
    prisma.document.findUnique.mockResolvedValue({
      ...createdDocument,
      status: DocumentStatus.SIGNED,
      isOffboarding: true,
      items: [
        {
          id: 'item-1',
          returnDisposition: 'NOT_RETURNED',
          returnCondition: null,
          exceptionReason: 'Équipement perdu',
          exceptionApprovedAt: null,
        },
      ],
      signedFiles: [],
      files: [],
      reminders: [],
      statusHistory: [],
    });

    await expect(service.markArchived('doc-1', user)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('enregistre une approbation d’exception avec son auteur et sa note', async () => {
    prisma.document.findUnique.mockResolvedValue({
      ...createdDocument,
      status: DocumentStatus.SIGNED,
      isOffboarding: true,
      items: [
        {
          id: 'item-1',
          returnDisposition: 'NOT_RETURNED',
          returnCondition: null,
          exceptionReason: 'Équipement perdu',
          exceptionApprovedAt: null,
        },
      ],
      signedFiles: [],
      files: [],
      reminders: [],
      statusHistory: [],
    });

    await service.approveOffboardingException('doc-1', 'item-1', 'Validation manager', user);

    expect(prisma.documentItem.updateMany).toHaveBeenCalledWith({
      where: { id: 'item-1', documentId: 'doc-1', exceptionApprovedAt: null },
      data: expect.objectContaining({
        exceptionApprovedById: user.userId,
        exceptionApprovalNote: 'Validation manager',
      }),
    });
  });

  it('enregistre une relance uniquement pour une signature en attente', async () => {
    prisma.document.findUnique.mockResolvedValue({
      ...createdDocument,
      status: DocumentStatus.WAITING_SIGNATURE,
      items: [],
      signedFiles: [],
      files: [],
      reminders: [],
      statusHistory: [],
    });

    await service.recordReminder('doc-1', 'Relance effectuée.', user);

    expect(prisma.documentReminder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { documentId: 'doc-1', createdById: user.userId, note: 'Relance effectuée.' },
      }),
    );
  });
});
