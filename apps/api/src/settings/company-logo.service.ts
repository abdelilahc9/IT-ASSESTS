import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import { SettingsService } from './settings.service';
import { STORAGE_PROVIDER, IStorageProvider } from '../storage/storage-provider.interface';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/audit-action.enum';
import {
  LogoMimeType,
  detectLogoMimeType,
  logoExtensionForMimeType,
  looksLikeSvg,
} from '../common/file-type.util';
import { getCompanyLogoDataUrl as getBundledLogoDataUrl } from '../pdf/templates/brand-assets';

export const MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024; // 2 Mo

export interface LogoFile {
  buffer: Buffer;
  size: number;
}

/**
 * Logo société imprimé en en-tête des documents.
 *
 * Ordre de résolution :
 *   1. logo téléversé par un administrateur (chemin en base, fichier dans
 *      le stockage documentaire) ;
 *   2. logo livré avec l'application (`src/pdf/assets/logo.*`) ;
 *   3. `null`, qui déclenche le repli typographique du template.
 *
 * Un niveau illisible fait passer au suivant : la génération d'un document
 * ne doit jamais échouer à cause du logo.
 */
@Injectable()
export class CompanyLogoService {
  private readonly logger = new Logger(CompanyLogoService.name);

  /**
   * `undefined` = pas encore résolu. Le cache évite de relire le stockage à
   * chaque PDF ; il est invalidé à chaque upload ou suppression, sinon
   * l'ancien logo resterait servi jusqu'au redémarrage de l'API.
   */
  private cachedDataUrl: string | null | undefined;

  constructor(
    private readonly settingsService: SettingsService,
    @Inject(STORAGE_PROVIDER) private readonly storageProvider: IStorageProvider,
    private readonly auditService: AuditService,
  ) {}

  async getLogoDataUrl(): Promise<string | null> {
    if (this.cachedDataUrl !== undefined) {
      return this.cachedDataUrl;
    }

    const configured = await this.readConfiguredLogo();
    this.cachedDataUrl = configured
      ? `data:${configured.mimeType};base64,${configured.buffer.toString('base64')}`
      : getBundledLogoDataUrl();

    return this.cachedDataUrl;
  }

  invalidateCache(): void {
    this.cachedDataUrl = undefined;
  }

  /** Logo téléversé, pour l'aperçu de l'administration. 404 si aucun. */
  async getConfiguredLogoOrThrow(): Promise<{ buffer: Buffer; mimeType: LogoMimeType }> {
    const configured = await this.readConfiguredLogo();
    if (!configured) {
      throw new NotFoundException('Aucun logo personnalisé : le logo par défaut est utilisé.');
    }
    return configured;
  }

  async upload(
    file: LogoFile,
    userId: string,
    ipAddress?: string,
  ): Promise<{ mimeType: LogoMimeType; size: number }> {
    if (!file?.buffer || file.size === 0) {
      throw new BadRequestException('Aucun fichier reçu.');
    }

    if (file.size > MAX_LOGO_SIZE_BYTES) {
      throw new BadRequestException('Logo trop volumineux (2 Mo maximum).');
    }

    // Le SVG est du XML : il peut embarquer des scripts et des références
    // externes, que Puppeteer exécuterait au rendu du PDF.
    if (looksLikeSvg(file.buffer)) {
      throw new BadRequestException(
        "Le format SVG n'est pas accepté pour des raisons de sécurité. Utilisez PNG, JPEG ou WebP.",
      );
    }

    // Type déterminé par le contenu, jamais par l'extension ou le
    // Content-Type déclarés par le navigateur.
    const mimeType = detectLogoMimeType(file.buffer);
    if (!mimeType) {
      throw new BadRequestException('Format non reconnu. Formats acceptés : PNG, JPEG, WebP.');
    }

    const previousPath = await this.settingsService.getCompanyLogoPath();

    // Nom généré côté serveur : jamais le nom fourni par l'utilisateur.
    const relativePath = `branding/logo-${Date.now()}-${crypto
      .randomBytes(4)
      .toString('hex')}.${logoExtensionForMimeType(mimeType)}`;

    const stored = await this.storageProvider.save({ relativePath, content: file.buffer });
    await this.settingsService.setCompanyLogoPath(stored.storagePath, userId);
    this.invalidateCache();

    // L'ancien fichier n'est supprimé qu'une fois le nouveau chemin
    // enregistré : à aucun moment la configuration ne pointe vers un fichier
    // absent.
    if (previousPath && previousPath !== stored.storagePath) {
      await this.deleteQuietly(previousPath);
    }

    await this.auditService.record({
      userId,
      action: AuditAction.CONFIGURATION_CHANGE,
      entityType: 'ApplicationSetting',
      entityId: 'pdf.company.logoPath',
      ipAddress,
      metadata: { operation: 'UPLOAD_LOGO', mimeType, sizeBytes: file.size },
    });

    return { mimeType, size: file.size };
  }

  /** Revient au logo livré avec l'application. */
  async reset(userId: string, ipAddress?: string): Promise<void> {
    const previousPath = await this.settingsService.getCompanyLogoPath();

    await this.settingsService.clearCompanyLogoPath(userId);
    this.invalidateCache();

    if (previousPath) {
      await this.deleteQuietly(previousPath);
    }

    await this.auditService.record({
      userId,
      action: AuditAction.CONFIGURATION_CHANGE,
      entityType: 'ApplicationSetting',
      entityId: 'pdf.company.logoPath',
      ipAddress,
      metadata: { operation: 'RESET_LOGO' },
    });
  }

  private async readConfiguredLogo(): Promise<{ buffer: Buffer; mimeType: LogoMimeType } | null> {
    const storagePath = await this.settingsService.getCompanyLogoPath();
    if (!storagePath) return null;

    try {
      const buffer = await this.storageProvider.read(storagePath);
      // Le type est redétecté à la lecture : un fichier altéré sur le disque
      // ne doit pas être inliné sous un faux type.
      const mimeType = detectLogoMimeType(buffer);
      if (!mimeType) {
        this.logger.warn(
          `Logo configuré illisible (${storagePath}) : repli sur le logo par défaut.`,
        );
        return null;
      }
      return { buffer, mimeType };
    } catch (error) {
      this.logger.warn(
        `Logo configuré introuvable (${storagePath}) : repli sur le logo par défaut. ${(error as Error).message}`,
      );
      return null;
    }
  }

  private async deleteQuietly(storagePath: string): Promise<void> {
    try {
      await this.storageProvider.delete(storagePath);
    } catch (error) {
      // Un fichier orphelin ne justifie pas de faire échouer l'opération.
      this.logger.warn(`Ancien logo non supprimé (${storagePath}) : ${(error as Error).message}`);
    }
  }
}
