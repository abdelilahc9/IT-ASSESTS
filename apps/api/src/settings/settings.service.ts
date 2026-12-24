import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  COMPANY_IDENTITY_FIELDS,
  CompanyIdentity,
  DEFAULT_COMPANY_IDENTITY,
} from '../pdf/templates/company-identity';

export const SETTINGS_KEYS = {
  AFFECTATION_ENGAGEMENT_TEXT: 'pdf.affectation.engagementText',
  DECHARGE_ENGAGEMENT_TEXT: 'pdf.decharge.engagementText',
  REMPLACEMENT_ENGAGEMENT_TEXT: 'pdf.remplacement.engagementText',
  COMPANY_IDENTITY: 'pdf.company.identity',
  COMPANY_LOGO_PATH: 'pdf.company.logoPath',
} as const;

/**
 * Sous-ensemble des clés dont la valeur est du texte libre, seules
 * modifiables par la route générique des textes d'engagement.
 *
 * Cette liste est délibérément distincte de `SETTINGS_KEYS` : autoriser
 * toutes les clés reviendrait à laisser écraser l'identité société (objet
 * JSON) ou le chemin du logo par une simple chaîne de caractères.
 */
export const ENGAGEMENT_TEXT_KEYS = [
  SETTINGS_KEYS.AFFECTATION_ENGAGEMENT_TEXT,
  SETTINGS_KEYS.DECHARGE_ENGAGEMENT_TEXT,
  SETTINGS_KEYS.REMPLACEMENT_ENGAGEMENT_TEXT,
] as const;

/**
 * Valeurs par défaut reprises mot pour mot du modèle Word officiel
 * « Fiche Affectation » du service IT, afin que les documents générés soient
 * juridiquement identiques aux documents papier existants.
 *
 * Ces textes restent modifiables par un administrateur via /settings : la
 * valeur en base prend toujours le pas sur ces valeurs par défaut.
 */
const DEFAULT_VALUES: Record<string, string> = {
  [SETTINGS_KEYS.AFFECTATION_ENGAGEMENT_TEXT]:
    "Je m'engage par la présente à utiliser les équipements IT conformément à leur objet, à " +
    'aviser la Société immédiatement en cas de perte ou de vol et à les restituer à la ' +
    'cessation du contrat qui nous lie.',
  [SETTINGS_KEYS.DECHARGE_ENGAGEMENT_TEXT]:
    'Je soussigné(e) [NOM UTILISATEUR], confirme avoir restitué au Service IT les équipements ' +
    'mentionnés ci-dessus et reconnais être libéré(e) de toute obligation de restitution les ' +
    'concernant.',
  [SETTINGS_KEYS.REMPLACEMENT_ENGAGEMENT_TEXT]:
    "Je m'engage par la présente à utiliser les équipements IT remis en remplacement " +
    'conformément à leur objet, à aviser la Société immédiatement en cas de perte ou de vol et ' +
    'à les restituer à la cessation du contrat qui nous lie.',
};

/**
 * Fournit les textes configurables utilisés dans les templates PDF
 * (§8/§9 du cahier des charges : "le texte doit être configurable dans les
 * paramètres, ne pas le coder directement dans le composant PDF").
 *
 * Stockage dans ApplicationSetting (déjà présent dans le schéma). Une valeur
 * par défaut est utilisée si le paramètre n'a encore jamais été enregistré,
 * pour ne jamais bloquer la génération d'un document.
 */
@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getText(key: string): Promise<string> {
    const setting = await this.prisma.applicationSetting.findUnique({ where: { key } });
    if (setting && typeof setting.value === 'string') {
      return setting.value;
    }
    if (setting && typeof setting.value === 'object' && setting.value !== null) {
      const value = (setting.value as { text?: string }).text;
      if (typeof value === 'string') return value;
    }
    return DEFAULT_VALUES[key] ?? '';
  }

  async setText(key: string, text: string, userId: string): Promise<void> {
    await this.prisma.applicationSetting.upsert({
      where: { key },
      update: { value: text, updatedById: userId },
      create: { key, value: text, updatedById: userId },
    });
  }

  /**
   * Identité société effective : valeurs enregistrées superposées aux
   * valeurs par défaut du modèle Word. La fusion garantit qu'une clé
   * partiellement remplie en base ne laisse jamais un champ vide dans le PDF.
   */
  async getCompanyIdentity(): Promise<CompanyIdentity> {
    const setting = await this.prisma.applicationSetting.findUnique({
      where: { key: SETTINGS_KEYS.COMPANY_IDENTITY },
    });

    if (!setting || typeof setting.value !== 'object' || setting.value === null) {
      return { ...DEFAULT_COMPANY_IDENTITY };
    }

    const stored = setting.value as Record<string, unknown>;
    const identity = { ...DEFAULT_COMPANY_IDENTITY };

    for (const field of COMPANY_IDENTITY_FIELDS) {
      const value = stored[field];
      // Une chaîne vide est traitée comme absente : le pied de page légal ne
      // doit pas afficher de ligne vide si un champ a été effacé.
      if (typeof value === 'string' && value.trim().length > 0) {
        identity[field] = value;
      }
    }

    return identity;
  }

  /**
   * Enregistre une identité partielle en la fusionnant avec l'existant,
   * afin qu'un formulaire n'envoyant qu'un champ n'efface pas les autres.
   */
  async setCompanyIdentity(
    partial: Partial<CompanyIdentity>,
    userId: string,
  ): Promise<CompanyIdentity> {
    const current = await this.getCompanyIdentity();
    const merged = { ...current };

    for (const field of COMPANY_IDENTITY_FIELDS) {
      const value = partial[field];
      if (typeof value === 'string' && value.trim().length > 0) {
        merged[field] = value.trim();
      }
    }

    await this.prisma.applicationSetting.upsert({
      where: { key: SETTINGS_KEYS.COMPANY_IDENTITY },
      update: { value: merged, updatedById: userId },
      create: { key: SETTINGS_KEYS.COMPANY_IDENTITY, value: merged, updatedById: userId },
    });

    return merged;
  }

  /** Chemin de stockage du logo téléversé, ou `null` si aucun. */
  async getCompanyLogoPath(): Promise<string | null> {
    const setting = await this.prisma.applicationSetting.findUnique({
      where: { key: SETTINGS_KEYS.COMPANY_LOGO_PATH },
    });
    return typeof setting?.value === 'string' && setting.value.length > 0 ? setting.value : null;
  }

  async setCompanyLogoPath(storagePath: string, userId: string): Promise<void> {
    await this.prisma.applicationSetting.upsert({
      where: { key: SETTINGS_KEYS.COMPANY_LOGO_PATH },
      update: { value: storagePath, updatedById: userId },
      create: { key: SETTINGS_KEYS.COMPANY_LOGO_PATH, value: storagePath, updatedById: userId },
    });
  }

  /** Repasse au logo par défaut en vidant la clé, sans supprimer la ligne. */
  async clearCompanyLogoPath(userId: string): Promise<void> {
    await this.prisma.applicationSetting.upsert({
      where: { key: SETTINGS_KEYS.COMPANY_LOGO_PATH },
      update: { value: '', updatedById: userId },
      create: { key: SETTINGS_KEYS.COMPANY_LOGO_PATH, value: '', updatedById: userId },
    });
  }

  async getAllEngagementTexts(): Promise<Record<string, string>> {
    const [affectation, decharge, remplacement] = await Promise.all([
      this.getText(SETTINGS_KEYS.AFFECTATION_ENGAGEMENT_TEXT),
      this.getText(SETTINGS_KEYS.DECHARGE_ENGAGEMENT_TEXT),
      this.getText(SETTINGS_KEYS.REMPLACEMENT_ENGAGEMENT_TEXT),
    ]);
    return {
      [SETTINGS_KEYS.AFFECTATION_ENGAGEMENT_TEXT]: affectation,
      [SETTINGS_KEYS.DECHARGE_ENGAGEMENT_TEXT]: decharge,
      [SETTINGS_KEYS.REMPLACEMENT_ENGAGEMENT_TEXT]: remplacement,
    };
  }
}
