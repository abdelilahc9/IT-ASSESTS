import { NotFoundException } from '@nestjs/common';
import { DocumentsService } from './documents.service';
import { DocumentStatus, DocumentType } from '@prisma/client';
import { DEFAULT_COMPANY_IDENTITY } from '../pdf/templates/company-identity';

/**
 * Ces tests vérifient en priorité le changement central de cette version :
 * la création d'un document n'appelle plus JAMAIS Jira. Toutes les
 * informations employé/matériel proviennent directement du DTO (saisie
 * manuelle), ce qui est vérifié ici par l'ABSENCE d'injection de
 * JiraService dans le constructeur (le service ne le connaît même plus).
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
      },
      $transaction: jest.fn(async (cb) =>
        cb({
          document: { update: jest.fn() },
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

    service = new DocumentsService(
      prisma,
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

  it('crée une affectation directement à partir des données saisies, sans jamais appeler Jira', async () => {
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
    // Aucune méthode Jira n'existe sur ce service : la seule façon de le
    // vérifier de façon robuste est de constater qu'aucune propriété
    // jiraService n'a été injectée/utilisée.
    expect((service as any).jiraService).toBeUndefined();
  });

  it('retourne le document existant sans recréer de doublon si idempotencyKey déjà utilisée', async () => {
    prisma.document.findUnique = jest.fn().mockResolvedValue(createdDocument);

    const dto = {
      employee: { lastName: 'Dupont', firstName: 'Jean' },
      operationDate: '2026-01-01',
      items: [{ materialType: 'Laptop', serialNumber: 'SN-001' }],
    } as any;

    const result = await service.createAffectation(dto, user, 'idem-key-123');

    expect(result).toEqual(createdDocument);
    expect(prisma.document.create).not.toHaveBeenCalled();
  });

  it('marque isOffboarding=true sur une décharge quand demandé, tout en restant de type DECHARGE', async () => {
    const dto = {
      employee: { lastName: 'Martin', firstName: 'Alice' },
      operationDate: '2026-02-01',
      isOffboarding: true,
      items: [{ materialType: 'Laptop', serialNumber: 'SN-002', returnCondition: 'BON_ETAT' }],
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
});
