import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { Document, DocumentFileType, DocumentStatus, DocumentType } from '@prisma/client';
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

/**
 * Service métier générique pour les 3 types de documents (Affectation,
 * Décharge/Offboarding, Remplacement).
 *
 * V1 : la saisie est entièrement manuelle. Ce service ne fait plus AUCUN
 * appel à Jira pour valider ou compléter l'employé/le matériel — toutes les
 * informations proviennent directement des DTO envoyés par le wizard. Les
 * briques Jira (JiraModule, IJiraProvider, Mock/LiveJiraProvider) restent
 * disponibles ailleurs dans l'application pour une future V2, mais ne sont
 * plus sollicitées ici.
 *
 * Les informations saisies sont figées en snapshot dès la création : un
 * document créé aujourd'hui continue d'afficher exactement les mêmes
 * informations même si les données sont modifiées ailleurs plus tard.
 */
@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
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
    if (existing) return existing;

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
    if (existing) return existing;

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
            assetTypeSnapshot: item.materialType,
            assetNameSnapshot: item.model
              ? `${item.materialType} ${item.model}`
              : item.materialType,
            brandSnapshot: item.brand,
            modelSnapshot: item.model ?? '-',
            assetTagSnapshot: item.assetTag,
            serialNumberSnapshot: item.serialNumber,
            returnCondition: item.returnCondition,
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
    if (existing) return existing;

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
  // Construction du snapshot employé (saisie manuelle)
  // ---------------------------------------------------------------------

  private buildEmployeeSnapshotData(employee: EmployeeSnapshotDto) {
    const fullName = `${employee.lastName.toUpperCase()} ${employee.firstName}`.trim();
    return {
      employeeNameSnapshot: fullName,
      employeeEmailSnapshot: employee.email,
      employeeNumberSnapshot: employee.employeeNumber,
      employeeDepartmentSnapshot: employee.department,
      employeeJobTitleSnapshot: employee.jobTitle,
      employeeSiteSnapshot: employee.site,
      // employeeExternalId reste null en V1 (saisie manuelle, pas de
      // source Jira). Redeviendra pertinent avec l'intégration Jira future.
    };
  }

  // ---------------------------------------------------------------------
  // GÉNÉRATION PDF (commune)
  // ---------------------------------------------------------------------

  private async generateAndAttachPdf(documentId: string, user: AuthenticatedUser): Promise<void> {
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
          comment: item.comment ?? undefined,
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
      await tx.document.update({
        where: { id: document.id },
        data: { originalPdfPath: stored.storagePath, status: DocumentStatus.GENERATED },
      });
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
  async getByIdOrThrow(id: string, _user: AuthenticatedUser): Promise<Document> {
    const document = await this.prisma.document.findUnique({
      where: { id },
      include: {
        items: true,
        signedFiles: true,
        files: true,
        statusHistory: { orderBy: { changedAt: 'asc' } },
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
    const updated = await this.prisma.$transaction(async (tx) => {
      const doc = await tx.document.update({
        where: { id },
        data: { status: DocumentStatus.ARCHIVED, archivedAt: new Date() },
      });
      await tx.documentStatusHistory.create({
        data: {
          documentId: id,
          fromStatus: document.status,
          toStatus: DocumentStatus.ARCHIVED,
          changedById: user.userId,
        },
      });
      return doc;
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
      const doc = await tx.document.update({
        where: { id },
        data: {
          status: DocumentStatus.CANCELLED,
          cancelledAt: new Date(),
          cancelReason: reason,
        },
      });
      await tx.documentStatusHistory.create({
        data: {
          documentId: id,
          fromStatus: document.status,
          toStatus: DocumentStatus.CANCELLED,
          changedById: user.userId,
          note: reason,
        },
      });
      return doc;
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

    const updated = await this.prisma.$transaction(async (tx) => {
      const doc = await tx.document.update({ where: { id }, data: { status: toStatus } });
      await tx.documentStatusHistory.create({
        data: {
          documentId: id,
          fromStatus: document.status,
          toStatus,
          changedById: user.userId,
        },
      });
      return doc;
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
}
