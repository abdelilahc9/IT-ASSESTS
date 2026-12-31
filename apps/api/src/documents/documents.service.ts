import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { Document, DocumentFileType, DocumentStatus, DocumentType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NumberingService } from '../numbering/numbering.service';
import { PdfService } from '../pdf/pdf.service';
import { QrCodeService } from '../pdf/qr-code.service';
import { STORAGE_PROVIDER, IStorageProvider } from '../storage/storage-provider.interface';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/audit-action.enum';
import { SettingsService, SETTINGS_KEYS } from '../settings/settings.service';
import { CreateAffectationDto } from './dto/create-affectation.dto';
import { CreateDechargeDto } from './dto/create-decharge.dto';
import { CreateRemplacementDto } from './dto/create-remplacement.dto';
import { EmployeeSnapshotDto } from './dto/employee-snapshot.dto';
import { JiraService } from '../jira/jira.service';
import { renderAffectationHtml } from '../pdf/templates/affectation.template';
import { renderDechargeHtml } from '../pdf/templates/decharge.template';
import { renderRemplacementHtml } from '../pdf/templates/remplacement.template';
import { renderLegalFooterTemplate } from '../pdf/templates/layout';
import { CompanyLogoService } from '../settings/company-logo.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';

const RETURN_CONDITION_LABELS: Record<string, string> = {
  BON_ETAT: 'Bon état',
  EN_PANNE: 'En panne',
  ENDOMMAGE: 'Endommagé',
  PERDU: 'Perdu',
  MANQUANT: 'Manquant', // valeur historique, conservée pour l'affichage des anciens documents
  AUTRE: 'Autre',
};

const REPLACEMENT_REASON_LABELS: Record<string, string> = {
  PANNE: 'Panne',
  CASSE: 'Casse',
  PERTE: 'Perte',
  VOL: 'Vol',
  OBSOLESCENCE: 'Obsolescence',
  UPGRADE: 'Upgrade',
  AUTRE: 'Autre',
};

type DocumentDetails = Prisma.DocumentGetPayload<{
  include: {
    items: { include: { exceptionApprovedBy: { select: { displayName: true } } } };
    signedFiles: true;
    files: true;
    reminders: { include: { createdBy: { select: { displayName: true } } } };
    statusHistory: { include: { changedBy: { select: { displayName: true } } } };
  };
}>;

export interface DocumentWorkQueueAction {
  id: string;
  documentId: string;
  itemId?: string;
  reference: string;
  employeeName: string;
  action: 'RETRY_PDF' | 'SIGNATURE_FOLLOWUP' | 'VERIFY_AND_ARCHIVE' | 'APPROVE_EXCEPTION';
  label: string;
  itemName?: string;
  exceptionReason?: string | null;
  createdAt: Date;
  nextDueAt?: Date;
  overdue: boolean;
  lastReminderAt?: Date | null;
}

/**
 * Service métier générique pour les 3 types de documents (Affectation,
 * Décharge/Offboarding, Remplacement).
 *
 * Les données métier sont reçues en snapshot depuis le wizard. L'offboarding
 * vérifie côté serveur la correspondance Entra/Jira et l'exhaustivité de sa
 * checklist avant de créer le document.
 *
 * Les informations saisies sont figées en snapshot dès la création : un
 * document créé aujourd'hui continue d'afficher exactement les mêmes
 * informations même si les données sont modifiées ailleurs plus tard.
 */
@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jiraService: JiraService,
    private readonly numberingService: NumberingService,
    private readonly pdfService: PdfService,
    private readonly qrCodeService: QrCodeService,
    private readonly auditService: AuditService,
    private readonly settingsService: SettingsService,
    @Inject(STORAGE_PROVIDER) private readonly storageProvider: IStorageProvider,
    private readonly companyLogoService: CompanyLogoService,
  ) {}

  // ---------------------------------------------------------------------
  // AFFECTATION
  // ---------------------------------------------------------------------

  async createAffectation(
    dto: CreateAffectationDto,
    user: AuthenticatedUser,
    idempotencyKey?: string,
  ): Promise<Document> {
    const existing = await this.findByIdempotencyKey(idempotencyKey);
    if (existing) return this.returnExistingOrRecover(existing, user);

    const reference = await this.numberingService.generateNextReference(DocumentType.AFFECTATION);

    const document = await this.prisma.document.create({
      data: {
        reference,
        type: DocumentType.AFFECTATION,
        status: DocumentStatus.DRAFT,
        idempotencyKey,
        ...this.buildEmployeeSnapshotData(dto.employee),
        createdById: user.userId,
        technicianNameSnapshot: user.displayName,
        operationDate: new Date(dto.operationDate),
        comments: dto.comments,
        items: {
          create: dto.items.map((item) => ({
            jiraAssetId: item.jiraAssetId,
            assetTypeSnapshot: item.materialType,
            assetNameSnapshot: item.model
              ? `${item.materialType} ${item.model}`
              : item.materialType,
            brandSnapshot: item.brand,
            modelSnapshot: item.model ?? '-',
            assetTagSnapshot: item.assetTag,
            serialNumberSnapshot: item.serialNumber,
            comment: item.comment,
          })),
        },
      },
      include: { items: true },
    });

    await this.auditService.record({
      userId: user.userId,
      action: AuditAction.CREATE_DOCUMENT,
      entityType: 'Document',
      entityId: document.id,
      metadata: { type: 'AFFECTATION', reference: document.reference },
    });

    await this.generateAndAttachPdf(document.id, user);

    return this.getByIdOrThrow(document.id, user);
  }

  // ---------------------------------------------------------------------
  // DECHARGE (inclut la variante "Offboarding")
  // ---------------------------------------------------------------------

  async createDecharge(
    dto: CreateDechargeDto,
    user: AuthenticatedUser,
    idempotencyKey?: string,
  ): Promise<Document> {
    const existing = await this.findByIdempotencyKey(idempotencyKey);
    if (existing) return this.returnExistingOrRecover(existing, user);

    if (dto.items.length === 0 && !dto.isOffboarding) {
      throw new BadRequestException('Au moins un équipement doit être ajouté.');
    }

    if (dto.isOffboarding) {
      await this.validateOffboardingInventory(dto, user);
      for (const item of dto.items) {
        const needsApproval = this.requiresOffboardingApproval(item.returnDisposition, item.returnCondition);
        if (!item.returnDisposition) {
          throw new BadRequestException('Chaque matériel de l’offboarding doit avoir un résultat.');
        }
        if (item.returnDisposition === 'RETURNED' && !item.returnCondition) {
          throw new BadRequestException('L’état de chaque matériel restitué est obligatoire.');
        }
        if (needsApproval && !item.exceptionReason?.trim()) {
          throw new BadRequestException(
            'Un motif est obligatoire pour toute perte, détérioration ou non-restitution.',
          );
        }
      }
    }

    const reference = await this.numberingService.generateNextReference(DocumentType.DECHARGE);

    const document = await this.prisma.document.create({
      data: {
        reference,
        type: DocumentType.DECHARGE,
        status: DocumentStatus.DRAFT,
        idempotencyKey,
        isOffboarding: dto.isOffboarding ?? false,
        ...this.buildEmployeeSnapshotData(dto.employee),
        createdById: user.userId,
        technicianNameSnapshot: user.displayName,
        operationDate: new Date(dto.operationDate),
        comments: dto.comments,
        items: {
          create: dto.items.map((item) => ({
            jiraAssetId: item.jiraAssetId,
            assetTypeSnapshot: item.materialType,
            assetNameSnapshot: item.model
              ? `${item.materialType} ${item.model}`
              : item.materialType,
            brandSnapshot: item.brand,
            modelSnapshot: item.model ?? '-',
            assetTagSnapshot: item.assetTag,
            serialNumberSnapshot: item.serialNumber,
            returnCondition: item.returnCondition,
            returnDisposition: item.returnDisposition ?? 'RETURNED',
            exceptionReason: item.exceptionReason?.trim() || null,
            comment: item.comment,
          })),
        },
      },
      include: { items: true },
    });

    await this.auditService.record({
      userId: user.userId,
      action: AuditAction.CREATE_DOCUMENT,
      entityType: 'Document',
      entityId: document.id,
      metadata: {
        type: 'DECHARGE',
        reference: document.reference,
        isOffboarding: dto.isOffboarding,
      },
    });

    await this.generateAndAttachPdf(document.id, user);

    return this.getByIdOrThrow(document.id, user);
  }

  // ---------------------------------------------------------------------
  // REMPLACEMENT
  // ---------------------------------------------------------------------

  async createRemplacement(
    dto: CreateRemplacementDto,
    user: AuthenticatedUser,
    idempotencyKey?: string,
  ): Promise<Document> {
    const existing = await this.findByIdempotencyKey(idempotencyKey);
    if (existing) return this.returnExistingOrRecover(existing, user);

    const reference = await this.numberingService.generateNextReference(DocumentType.REMPLACEMENT);

    const document = await this.prisma.document.create({
      data: {
        reference,
        type: DocumentType.REMPLACEMENT,
        status: DocumentStatus.DRAFT,
        idempotencyKey,
        ...this.buildEmployeeSnapshotData(dto.employee),
        createdById: user.userId,
        technicianNameSnapshot: user.displayName,
        operationDate: new Date(dto.operationDate),
        replacementReason: dto.replacementReason,
        comments: dto.comments,
        items: {
          create: dto.items.map((item) => ({
            jiraAssetId: item.replacement.jiraAssetId,
            previousJiraAssetId: item.previous.jiraAssetId,
            assetTypeSnapshot: item.replacement.materialType,
            assetNameSnapshot: item.replacement.model
              ? `${item.replacement.materialType} ${item.replacement.model}`
              : item.replacement.materialType,
            brandSnapshot: item.replacement.brand,
            modelSnapshot: item.replacement.model ?? '-',
            assetTagSnapshot: item.replacement.assetTag,
            serialNumberSnapshot: item.replacement.serialNumber,
            previousBrandSnapshot: item.previous.brand,
            previousModelSnapshot: item.previous.model ?? '-',
            previousAssetTagSnapshot: item.previous.assetTag,
            previousSerialNumberSnapshot: item.previous.serialNumber,
            comment: item.comment,
          })),
        },
      },
      include: { items: true },
    });

    await this.auditService.record({
      userId: user.userId,
      action: AuditAction.CREATE_DOCUMENT,
      entityType: 'Document',
      entityId: document.id,
      metadata: { type: 'REMPLACEMENT', reference: document.reference },
    });

    await this.generateAndAttachPdf(document.id, user);

    return this.getByIdOrThrow(document.id, user);
  }

  // ---------------------------------------------------------------------
  // Construction du snapshot employé (Entra ou saisie manuelle de secours)
  // ---------------------------------------------------------------------

  private buildEmployeeSnapshotData(employee: EmployeeSnapshotDto) {
    const fullName = `${employee.lastName.toUpperCase()} ${employee.firstName}`.trim();
    return {
      employeeExternalId: employee.externalId,
      employeeNameSnapshot: fullName,
      employeeEmailSnapshot: employee.email,
      employeeNumberSnapshot: employee.employeeNumber,
      employeeDepartmentSnapshot: employee.department,
      employeeJobTitleSnapshot: employee.jobTitle,
      employeeSiteSnapshot: employee.site,
    };
  }

  // ---------------------------------------------------------------------
  // GÉNÉRATION PDF (commune)
  // ---------------------------------------------------------------------

  private async generateAndAttachPdf(documentId: string, user: AuthenticatedUser): Promise<void> {
    const claim = await this.prisma.document.updateMany({
      where: {
        id: documentId,
        status: DocumentStatus.DRAFT,
        OR: [
          { pdfGenerationStatus: { in: ['PENDING', 'FAILED'] } },
          {
            pdfGenerationStatus: 'GENERATING',
            updatedAt: { lt: new Date(Date.now() - 15 * 60 * 1000) },
          },
        ],
      },
      data: { pdfGenerationStatus: 'GENERATING', pdfGenerationError: null },
    });
    if (claim.count !== 1) {
      throw new ConflictException('La génération PDF est déjà en cours ou le document ne peut pas être régénéré.');
    }

    try {
      await this.renderAndStorePdf(documentId, user);
    } catch (error) {
      await this.prisma.document.update({
        where: { id: documentId },
        data: {
          pdfGenerationStatus: 'FAILED',
          pdfGenerationError: 'Échec de génération du PDF. Vous pouvez relancer la génération.',
        },
      });
      this.logger.error(`Échec génération PDF pour ${documentId}`, error instanceof Error ? error.stack : undefined);
      throw error;
    }
  }

  private async renderAndStorePdf(documentId: string, user: AuthenticatedUser): Promise<void> {
    const document = await this.prisma.document.findUniqueOrThrow({
      where: { id: documentId },
      include: { items: true },
    });

    const qrCodeDataUrl = await this.qrCodeService.generateDataUrl(document.qrToken);
    const operationDateLabel = document.operationDate.toLocaleDateString('fr-FR');

    // Identité et logo sont résolus une seule fois puis injectés dans le
    // template : ils sont configurables en base et ne peuvent donc plus être
    // importés statiquement par les templates.
    const companyIdentity = await this.settingsService.getCompanyIdentity();
    const logoDataUrl = await this.companyLogoService.getLogoDataUrl();

    let html: string;
    if (document.type === DocumentType.AFFECTATION) {
      const engagementText = await this.settingsService.getText(
        SETTINGS_KEYS.AFFECTATION_ENGAGEMENT_TEXT,
      );
      html = renderAffectationHtml({
        reference: document.reference,
        operationDateLabel,
        employeeName: document.employeeNameSnapshot,
        employeeNumber: document.employeeNumberSnapshot ?? undefined,
        department: document.employeeDepartmentSnapshot ?? undefined,
        jobTitle: document.employeeJobTitleSnapshot ?? undefined,
        site: document.employeeSiteSnapshot ?? undefined,
        technicianName: document.technicianNameSnapshot,
        comments: document.comments ?? undefined,
        items: document.items.map((item) => ({
          assetType: item.assetTypeSnapshot,
          model: item.modelSnapshot,
          assetTag: item.assetTagSnapshot ?? undefined,
          serialNumber: item.serialNumberSnapshot,
          comment: item.comment ?? undefined,
        })),
        engagementText,
        qrCodeDataUrl,
        companyIdentity,
        logoDataUrl,
      });
    } else if (document.type === DocumentType.DECHARGE) {
      const engagementText = await this.settingsService.getText(
        SETTINGS_KEYS.DECHARGE_ENGAGEMENT_TEXT,
      );
      html = renderDechargeHtml({
        reference: document.reference,
        operationDateLabel,
        employeeName: document.employeeNameSnapshot,
        employeeNumber: document.employeeNumberSnapshot ?? undefined,
        department: document.employeeDepartmentSnapshot ?? undefined,
        jobTitle: document.employeeJobTitleSnapshot ?? undefined,
        site: document.employeeSiteSnapshot ?? undefined,
        technicianName: document.technicianNameSnapshot,
        comments: document.comments ?? undefined,
        isOffboarding: document.isOffboarding,
        items: document.items.map((item) => ({
          assetType: item.assetTypeSnapshot,
          model: item.modelSnapshot,
          assetTag: item.assetTagSnapshot ?? undefined,
          serialNumber: item.serialNumberSnapshot,
          returnCondition: RETURN_CONDITION_LABELS[item.returnCondition ?? 'AUTRE'],
          returnDisposition: item.returnDisposition ?? undefined,
          comment: [item.exceptionReason, item.comment].filter(Boolean).join(' — ') || undefined,
        })),
        engagementText,
        qrCodeDataUrl,
        companyIdentity,
        logoDataUrl,
      });
    } else {
      const engagementText = await this.settingsService.getText(
        SETTINGS_KEYS.REMPLACEMENT_ENGAGEMENT_TEXT,
      );
      html = renderRemplacementHtml({
        reference: document.reference,
        operationDateLabel,
        employeeName: document.employeeNameSnapshot,
        employeeNumber: document.employeeNumberSnapshot ?? undefined,
        department: document.employeeDepartmentSnapshot ?? undefined,
        jobTitle: document.employeeJobTitleSnapshot ?? undefined,
        site: document.employeeSiteSnapshot ?? undefined,
        technicianName: document.technicianNameSnapshot,
        replacementReason: REPLACEMENT_REASON_LABELS[document.replacementReason ?? 'AUTRE'],
        comments: document.comments ?? undefined,
        items: document.items.map((item) => ({
          assetType: item.assetTypeSnapshot,
          previousLabel: item.previousModelSnapshot ?? '-',
          previousAssetTag: item.previousAssetTagSnapshot ?? undefined,
          previousSerialNumber: item.previousSerialNumberSnapshot ?? '-',
          newLabel: item.modelSnapshot,
          newAssetTag: item.assetTagSnapshot ?? undefined,
          newSerialNumber: item.serialNumberSnapshot,
          comment: item.comment ?? undefined,
        })),
        engagementText,
        qrCodeDataUrl,
        companyIdentity,
        logoDataUrl,
      });
    }

    // Le pied de page légal est rendu par Puppeteer (et non dans le HTML)
    // afin d'apparaître sur toutes les pages avec la pagination, comme le
    // pied de page du modèle Word d'origine.
    const pdfBuffer = await this.pdfService.renderHtmlToPdf(html, {
      footerHtml: renderLegalFooterTemplate(companyIdentity),
    });

    const year = document.operationDate.getFullYear();
    const employeeFolderName = this.slugify(document.employeeNameSnapshot);
    const typeFolderName = this.typeFolderName(document.type);
    const relativePath = `${year}/${employeeFolderName}/${typeFolderName}/${document.reference}.pdf`;

    const stored = await this.storageProvider.save({ relativePath, content: pdfBuffer });
    const checksum = crypto.createHash('sha256').update(pdfBuffer).digest('hex');

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.document.updateMany({
        where: {
          id: document.id,
          status: DocumentStatus.DRAFT,
          pdfGenerationStatus: 'GENERATING',
        },
        data: {
          originalPdfPath: stored.storagePath,
          status: DocumentStatus.GENERATED,
          pdfGenerationStatus: 'READY',
          pdfGenerationError: null,
        },
      });
      if (updated.count !== 1) {
        throw new ConflictException(
          'Le document a changé de statut pendant la génération du PDF ; le résultat a été rejeté.',
        );
      }
      // Nouvelle table générique DocumentFile : les nouveaux développements
      // (dont l'affichage détaillé du document et le futur remplacement de
      // SignedFile) s'appuient sur cette table. originalPdfPath reste
      // renseigné en parallèle pour ne rien casser côté endpoints existants.
      await tx.documentFile.create({
        data: {
          documentId: document.id,
          type: DocumentFileType.GENERATED_PDF,
          storagePath: stored.storagePath,
          originalFileName: `${document.reference}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: pdfBuffer.length,
          checksumSha256: checksum,
        },
      });
      await tx.documentStatusHistory.create({
        data: {
          documentId: document.id,
          fromStatus: DocumentStatus.DRAFT,
          toStatus: DocumentStatus.GENERATED,
          changedById: user.userId,
        },
      });
    });

    await this.auditService.record({
      userId: user.userId,
      action: AuditAction.GENERATE_PDF,
      entityType: 'Document',
      entityId: document.id,
      metadata: { reference: document.reference },
    });
  }

  private typeFolderName(type: DocumentType): string {
    switch (type) {
      case DocumentType.AFFECTATION:
        return 'Affectations';
      case DocumentType.DECHARGE:
        return 'Decharges';
      case DocumentType.REMPLACEMENT:
        return 'Remplacements';
    }
  }

  private slugify(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  private async findByIdempotencyKey(idempotencyKey?: string): Promise<Document | null> {
    if (!idempotencyKey) return null;
    return this.prisma.document.findUnique({ where: { idempotencyKey } });
  }

  private async returnExistingOrRecover(
    existing: Document,
    user: AuthenticatedUser,
  ): Promise<Document> {
    if (existing.status !== DocumentStatus.DRAFT) return existing;
    if (
      existing.pdfGenerationStatus === 'READY' ||
      (existing.pdfGenerationStatus === 'GENERATING' &&
        existing.updatedAt.getTime() >= Date.now() - 15 * 60 * 1000)
    ) {
      return existing;
    }
    await this.generateAndAttachPdf(existing.id, user);
    return this.getByIdOrThrow(existing.id, user);
  }

  // ---------------------------------------------------------------------
  // LECTURE / RECHERCHE
  // ---------------------------------------------------------------------

  async list(filters: {
    type?: DocumentType;
    status?: DocumentStatus;
    search?: string;
    technician?: string;
    dateFrom?: string;
    dateTo?: string;
  }): Promise<Document[]> {
    return this.prisma.document.findMany({
      where: {
        type: filters.type,
        status: filters.status,
        ...(filters.technician
          ? { technicianNameSnapshot: { contains: filters.technician, mode: 'insensitive' } }
          : {}),
        ...(filters.dateFrom || filters.dateTo
          ? {
              operationDate: {
                ...(filters.dateFrom ? { gte: new Date(filters.dateFrom) } : {}),
                ...(filters.dateTo ? { lte: new Date(filters.dateTo) } : {}),
              },
            }
          : {}),
        ...(filters.search
          ? {
              OR: [
                { reference: { contains: filters.search, mode: 'insensitive' } },
                { employeeNameSnapshot: { contains: filters.search, mode: 'insensitive' } },
                { employeeEmailSnapshot: { contains: filters.search, mode: 'insensitive' } },
                { employeeNumberSnapshot: { contains: filters.search, mode: 'insensitive' } },
                {
                  items: {
                    some: {
                      OR: [
                        { serialNumberSnapshot: { contains: filters.search, mode: 'insensitive' } },
                        { modelSnapshot: { contains: filters.search, mode: 'insensitive' } },
                        { assetTagSnapshot: { contains: filters.search, mode: 'insensitive' } },
                      ],
                    },
                  },
                },
              ],
            }
          : {}),
      },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Contrôle d'accès au document par ID : tout utilisateur authentifié avec
   * un rôle valide peut consulter un document (l'application n'a pas de
   * notion de "propriétaire exclusif" documentée dans le cahier des
   * charges), mais l'accès est TOUJOURS vérifié via un guard backend
   * (JwtAuthGuard + RolesGuard), jamais par la simple connaissance de l'ID.
   */
  async getByIdOrThrow(id: string, _user: AuthenticatedUser): Promise<DocumentDetails> {
    const document = await this.prisma.document.findUnique({
      where: { id },
      include: {
        items: { include: { exceptionApprovedBy: { select: { displayName: true } } } },
        signedFiles: true,
        files: true,
        reminders: {
          orderBy: { createdAt: 'desc' },
          include: { createdBy: { select: { displayName: true } } },
        },
        statusHistory: {
          orderBy: { changedAt: 'asc' },
          include: { changedBy: { select: { displayName: true } } },
        },
      },
    });
    if (!document) {
      throw new NotFoundException('Document introuvable.');
    }
    return document;
  }

  async getByQrToken(qrToken: string): Promise<Document> {
    const document = await this.prisma.document.findUnique({
      where: { qrToken },
      include: { items: true },
    });
    if (!document) {
      throw new NotFoundException('Document introuvable.');
    }
    return document;
  }

  // ---------------------------------------------------------------------
  // CYCLE DE VIE
  // ---------------------------------------------------------------------

  async markPrinted(id: string, user: AuthenticatedUser): Promise<Document> {
    return this.transitionStatus(id, DocumentStatus.PRINTED, user, AuditAction.PRINT_DOCUMENT);
  }

  async markWaitingSignature(id: string, user: AuthenticatedUser): Promise<Document> {
    return this.transitionStatus(id, DocumentStatus.WAITING_SIGNATURE, user);
  }

  async markArchived(id: string, user: AuthenticatedUser): Promise<Document> {
    const document = await this.getByIdOrThrow(id, user);
    if (document.status !== DocumentStatus.SIGNED) {
      throw new BadRequestException('Seul un document SIGNED peut être archivé.');
    }
    if (
      document.isOffboarding &&
      document.items.some(
        (item) =>
          this.requiresOffboardingApproval(item.returnDisposition, item.returnCondition) &&
          !item.exceptionApprovedAt,
      )
    ) {
      throw new BadRequestException(
        'Les exceptions de restitution doivent être approuvées par un IT Manager avant archivage.',
      );
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.document.updateMany({
        where: { id, status: DocumentStatus.SIGNED },
        data: { status: DocumentStatus.ARCHIVED, archivedAt: new Date() },
      });
      if (changed.count !== 1) {
        throw new ConflictException('Le statut du document a changé. Actualisez puis réessayez.');
      }
      await tx.documentStatusHistory.create({
        data: {
          documentId: id,
          fromStatus: document.status,
          toStatus: DocumentStatus.ARCHIVED,
          changedById: user.userId,
        },
      });
      return tx.document.findUniqueOrThrow({ where: { id } });
    });
    await this.auditService.record({
      userId: user.userId,
      action: AuditAction.CHANGE_STATUS,
      entityType: 'Document',
      entityId: id,
      metadata: { toStatus: 'ARCHIVED' },
    });
    return updated;
  }

  /**
   * Annulation d'un document. Un document finalisé est immuable : on ne le
   * modifie jamais silencieusement. L'annulation est la seule opération de
   * correction possible, et reste elle-même journalisée.
   */
  async cancel(id: string, reason: string, user: AuthenticatedUser): Promise<Document> {
    const document = await this.getByIdOrThrow(id, user);
    if (document.status === DocumentStatus.CANCELLED) {
      throw new ConflictException('Ce document est déjà annulé.');
    }
    if (document.status === DocumentStatus.ARCHIVED) {
      throw new ForbiddenException(
        'Un document archivé ne peut plus être annulé directement. Contactez un administrateur.',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.document.updateMany({
        where: { id, status: document.status },
        data: {
          status: DocumentStatus.CANCELLED,
          cancelledAt: new Date(),
          cancelReason: reason,
        },
      });
      if (changed.count !== 1) {
        throw new ConflictException('Le statut du document a changé. Actualisez puis réessayez.');
      }
      await tx.documentStatusHistory.create({
        data: {
          documentId: id,
          fromStatus: document.status,
          toStatus: DocumentStatus.CANCELLED,
          changedById: user.userId,
          note: reason,
        },
      });
      return tx.document.findUniqueOrThrow({ where: { id } });
    });

    await this.auditService.record({
      userId: user.userId,
      action: AuditAction.CANCEL_DOCUMENT,
      entityType: 'Document',
      entityId: id,
      metadata: { reason },
    });

    return updated;
  }

  private async transitionStatus(
    id: string,
    toStatus: DocumentStatus,
    user: AuthenticatedUser,
    auditAction: AuditAction = AuditAction.CHANGE_STATUS,
  ): Promise<Document> {
    const document = await this.getByIdOrThrow(id, user);
    const allowedFrom: Partial<Record<DocumentStatus, DocumentStatus[]>> = {
      [DocumentStatus.PRINTED]: [DocumentStatus.GENERATED],
      [DocumentStatus.WAITING_SIGNATURE]: [DocumentStatus.GENERATED, DocumentStatus.PRINTED],
    };
    if (document.status === toStatus) return document;
    if (!allowedFrom[toStatus]?.includes(document.status)) {
      throw new ConflictException(
        `Transition de statut interdite : ${document.status} → ${toStatus}.`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.document.updateMany({
        where: { id, status: document.status },
        data: {
          status: toStatus,
          ...(toStatus === DocumentStatus.WAITING_SIGNATURE
            ? { signatureDueAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) }
            : {}),
        },
      });
      if (changed.count !== 1) {
        throw new ConflictException('Le statut du document a changé. Actualisez puis réessayez.');
      }
      await tx.documentStatusHistory.create({
        data: {
          documentId: id,
          fromStatus: document.status,
          toStatus,
          changedById: user.userId,
        },
      });
      return tx.document.findUniqueOrThrow({ where: { id } });
    });

    await this.auditService.record({
      userId: user.userId,
      action: auditAction,
      entityType: 'Document',
      entityId: id,
      metadata: { toStatus },
    });

    return updated;
  }

  async retryPdfGeneration(id: string, user: AuthenticatedUser): Promise<Document> {
    const document = await this.getByIdOrThrow(id, user);
    if (document.status !== DocumentStatus.DRAFT || document.originalPdfPath) {
      throw new ConflictException('Seul un brouillon sans PDF peut être relancé.');
    }
    await this.generateAndAttachPdf(id, user);
    return this.getByIdOrThrow(id, user);
  }

  async approveOffboardingException(
    documentId: string,
    itemId: string,
    note: string | undefined,
    user: AuthenticatedUser,
  ) {
    const document = await this.getByIdOrThrow(documentId, user);
    if (!document.isOffboarding || document.status === DocumentStatus.ARCHIVED || document.status === DocumentStatus.CANCELLED) {
      throw new ConflictException('Ce dossier ne permet pas l’approbation d’une exception.');
    }
    const item = document.items.find((entry) => entry.id === itemId);
    if (!item) throw new NotFoundException('Équipement introuvable dans cette checklist.');
    if (!this.requiresOffboardingApproval(item.returnDisposition, item.returnCondition)) {
      throw new BadRequestException('Cet équipement ne nécessite pas d’approbation.');
    }
    if (!item.exceptionReason?.trim()) {
      throw new BadRequestException('Le motif de l’exception doit être renseigné.');
    }
    if (item.exceptionApprovedAt) {
      throw new ConflictException('Cette exception est déjà approuvée.');
    }

    const approval = await this.prisma.documentItem.updateMany({
      where: { id: itemId, documentId, exceptionApprovedAt: null },
      data: {
        exceptionApprovedAt: new Date(),
        exceptionApprovedById: user.userId,
        ...(note?.trim() ? { exceptionApprovalNote: note.trim() } : {}),
      },
    });
    if (approval.count !== 1) {
      throw new ConflictException('Cette exception a déjà été traitée. Actualisez la page.');
    }
    await this.auditService.record({
      userId: user.userId,
      action: AuditAction.CHANGE_STATUS,
      entityType: 'DocumentItem',
      entityId: itemId,
      metadata: { documentId, action: 'OFFBOARDING_EXCEPTION_APPROVED' },
    });
    return this.getByIdOrThrow(documentId, user);
  }

  private requiresOffboardingApproval(disposition?: string | null, condition?: string | null): boolean {
    return (
      disposition === 'NOT_RETURNED' ||
      condition === 'ENDOMMAGE' ||
      condition === 'EN_PANNE' ||
      condition === 'PERDU'
    );
  }

  private async validateOffboardingInventory(dto: CreateDechargeDto, user: AuthenticatedUser) {
    const email = dto.employee.email?.trim().toLocaleLowerCase();
    if (!dto.employee.externalId || !email) {
      throw new BadRequestException(
        'Sélectionnez le collaborateur depuis l’annuaire de référence avant de créer un offboarding.',
      );
    }

    const employees = await this.jiraService.searchEmployees(email, user.userId);
    const jiraEmployee = employees.find(
      (employee) => employee.email.toLocaleLowerCase() === email,
    );
    if (!jiraEmployee) {
      throw new ConflictException(
        'La correspondance Entra/Jira du collaborateur est absente ; l’exhaustivité de la checklist ne peut pas être vérifiée.',
      );
    }

    const assignedAssets = await this.jiraService.getAssetsByEmployee(
      jiraEmployee.jiraAccountId,
      user.userId,
    );
    const submittedIds = dto.items.map((item) => item.jiraAssetId);
    if (submittedIds.some((id) => !id) || new Set(submittedIds).size !== submittedIds.length) {
      throw new BadRequestException(
        'Chaque ligne d’offboarding doit provenir de Jira Assets et apparaître une seule fois.',
      );
    }
    const assignedIds = new Set(assignedAssets.map((asset) => asset.jiraAssetId));
    if (
      assignedIds.size !== submittedIds.length ||
      submittedIds.some((id) => !id || !assignedIds.has(id))
    ) {
      throw new ConflictException(
        'La checklist ne correspond pas à tous les équipements actuellement attribués dans Jira Assets. Rechargez la liste.',
      );
    }
  }

  async recordReminder(documentId: string, note: string, user: AuthenticatedUser) {
    const document = await this.getByIdOrThrow(documentId, user);
    if (document.status !== DocumentStatus.WAITING_SIGNATURE) {
      throw new ConflictException('Une relance n’est possible que lorsque la signature est en attente.');
    }
    const reminder = await this.prisma.documentReminder.create({
      data: { documentId, createdById: user.userId, note: note.trim() },
      include: { createdBy: { select: { displayName: true } } },
    });
    await this.auditService.record({
      userId: user.userId,
      action: AuditAction.CHANGE_STATUS,
      entityType: 'Document',
      entityId: documentId,
      metadata: { action: 'SIGNATURE_REMINDER_RECORDED', reminderId: reminder.id },
    });
    return reminder;
  }

  async getWorkQueue() {
    const documents = await this.prisma.document.findMany({
      where: {
        status: { in: [DocumentStatus.DRAFT, DocumentStatus.WAITING_SIGNATURE, DocumentStatus.SIGNED] },
      },
      include: {
        items: { include: { exceptionApprovedBy: { select: { displayName: true } } } },
        reminders: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { updatedAt: 'asc' },
    });
    const now = Date.now();
    const actions = documents.flatMap((document) => {
      const rows: DocumentWorkQueueAction[] = [];
      if (
        document.status === DocumentStatus.DRAFT &&
        (document.pdfGenerationStatus === 'FAILED' ||
          document.pdfGenerationStatus === 'PENDING' ||
          (document.pdfGenerationStatus === 'GENERATING' &&
            document.updatedAt.getTime() < now - 15 * 60 * 1000))
      ) {
        rows.push({
          id: `${document.id}:pdf`,
          documentId: document.id,
          reference: document.reference,
          employeeName: document.employeeNameSnapshot,
          action: 'RETRY_PDF',
          label: 'Relancer le PDF',
          createdAt: document.updatedAt,
          overdue: false,
        });
      }
      if (document.status === DocumentStatus.WAITING_SIGNATURE) {
        const lastReminder = document.reminders[0]?.createdAt;
        const nextDue = new Date(
          (lastReminder ?? document.signatureDueAt ?? document.createdAt).getTime() +
            (lastReminder ? 7 : 0) * 24 * 60 * 60 * 1000,
        );
        rows.push({
          id: `${document.id}:signature`,
          documentId: document.id,
          reference: document.reference,
          employeeName: document.employeeNameSnapshot,
          action: 'SIGNATURE_FOLLOWUP',
          label: 'Suivre la signature',
          createdAt: document.updatedAt,
          nextDueAt: nextDue,
          overdue: nextDue.getTime() < now,
          lastReminderAt: lastReminder ?? null,
        });
      }
      if (document.status === DocumentStatus.SIGNED) {
        rows.push({
          id: `${document.id}:archive`,
          documentId: document.id,
          reference: document.reference,
          employeeName: document.employeeNameSnapshot,
          action: 'VERIFY_AND_ARCHIVE',
          label: 'Vérifier le scan et archiver',
          createdAt: document.updatedAt,
          overdue: false,
        });
      }
      for (const item of document.items) {
        if (
          document.isOffboarding &&
          this.requiresOffboardingApproval(item.returnDisposition, item.returnCondition) &&
          !item.exceptionApprovedAt
        ) {
          rows.push({
            id: `${document.id}:exception:${item.id}`,
            documentId: document.id,
            itemId: item.id,
            reference: document.reference,
            employeeName: document.employeeNameSnapshot,
            action: 'APPROVE_EXCEPTION',
            label: 'Approuver une exception',
            itemName: item.assetNameSnapshot,
            exceptionReason: item.exceptionReason,
            createdAt: document.updatedAt,
            overdue: false,
          });
        }
      }
      return rows;
    });
    return actions.sort((a, b) => {
      if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });
  }

  async getOperationalHistory() {
    return this.prisma.documentStatusHistory.findMany({
      orderBy: { changedAt: 'desc' },
      take: 200,
      include: {
        changedBy: { select: { displayName: true } },
        document: {
          select: {
            id: true,
            reference: true,
            type: true,
            employeeNameSnapshot: true,
          },
        },
      },
    });
  }
}
