import { SettingsService, SETTINGS_KEYS, ENGAGEMENT_TEXT_KEYS } from './settings.service';
import { DEFAULT_COMPANY_IDENTITY } from '../pdf/templates/company-identity';

describe('SettingsService', () => {
  let service: SettingsService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      applicationSetting: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue({}),
      },
    };
    service = new SettingsService(prisma);
  });

  it("retourne une valeur par défaut non vide si le paramètre n'a jamais été enregistré", async () => {
    const text = await service.getText(SETTINGS_KEYS.AFFECTATION_ENGAGEMENT_TEXT);
    expect(text.length).toBeGreaterThan(0);
  });

  it('retourne la valeur enregistrée en base si elle existe', async () => {
    prisma.applicationSetting.findUnique.mockResolvedValue({
      key: SETTINGS_KEYS.DECHARGE_ENGAGEMENT_TEXT,
      value: 'Texte personnalisé par un administrateur.',
    });

    const text = await service.getText(SETTINGS_KEYS.DECHARGE_ENGAGEMENT_TEXT);
    expect(text).toBe('Texte personnalisé par un administrateur.');
  });

  it('enregistre un nouveau texte via upsert', async () => {
    await service.setText(SETTINGS_KEYS.REMPLACEMENT_ENGAGEMENT_TEXT, 'Nouveau texte', 'admin-1');

    expect(prisma.applicationSetting.upsert).toHaveBeenCalledWith({
      where: { key: SETTINGS_KEYS.REMPLACEMENT_ENGAGEMENT_TEXT },
      update: { value: 'Nouveau texte', updatedById: 'admin-1' },
      create: {
        key: SETTINGS_KEYS.REMPLACEMENT_ENGAGEMENT_TEXT,
        value: 'Nouveau texte',
        updatedById: 'admin-1',
      },
    });
  });

  it('getAllEngagementTexts retourne les 3 clés attendues', async () => {
    const result = await service.getAllEngagementTexts();
    expect(Object.keys(result)).toEqual(
      expect.arrayContaining([
        SETTINGS_KEYS.AFFECTATION_ENGAGEMENT_TEXT,
        SETTINGS_KEYS.DECHARGE_ENGAGEMENT_TEXT,
        SETTINGS_KEYS.REMPLACEMENT_ENGAGEMENT_TEXT,
      ]),
    );
  });

  it("ENGAGEMENT_TEXT_KEYS n'expose pas les clés non textuelles", () => {
    // Garde-fou : la route générique des textes d'engagement ne doit jamais
    // pouvoir écraser l'identité société (objet JSON) ni le chemin du logo.
    expect(ENGAGEMENT_TEXT_KEYS).not.toContain(SETTINGS_KEYS.COMPANY_IDENTITY);
    expect(ENGAGEMENT_TEXT_KEYS).not.toContain(SETTINGS_KEYS.COMPANY_LOGO_PATH);
    expect(ENGAGEMENT_TEXT_KEYS).toHaveLength(3);
  });

  describe('identité société', () => {
    it('retombe intégralement sur les valeurs du modèle Word si rien en base', async () => {
      const identity = await service.getCompanyIdentity();
      expect(identity).toEqual(DEFAULT_COMPANY_IDENTITY);
    });

    it('superpose les valeurs enregistrées aux valeurs par défaut', async () => {
      prisma.applicationSetting.findUnique.mockResolvedValue({
        key: SETTINGS_KEYS.COMPANY_IDENTITY,
        value: { legalName: 'Nouvelle Raison Sociale', city: 'Rabat' },
      });

      const identity = await service.getCompanyIdentity();
      expect(identity.legalName).toBe('Nouvelle Raison Sociale');
      expect(identity.city).toBe('Rabat');
      // Les champs absents restent renseignés, sinon le pied de page légal
      // afficherait des lignes vides.
      expect(identity.addressLine).toBe(DEFAULT_COMPANY_IDENTITY.addressLine);
      expect(identity.legalMentions).toBe(DEFAULT_COMPANY_IDENTITY.legalMentions);
    });

    it('ignore une chaîne vide et conserve la valeur par défaut', async () => {
      prisma.applicationSetting.findUnique.mockResolvedValue({
        key: SETTINGS_KEYS.COMPANY_IDENTITY,
        value: { legalName: '   ', city: 'Tanger' },
      });

      const identity = await service.getCompanyIdentity();
      expect(identity.legalName).toBe(DEFAULT_COMPANY_IDENTITY.legalName);
      expect(identity.city).toBe('Tanger');
    });

    it('ignore une valeur non textuelle stockée en base', async () => {
      prisma.applicationSetting.findUnique.mockResolvedValue({
        key: SETTINGS_KEYS.COMPANY_IDENTITY,
        value: { legalName: 42, city: null },
      });

      const identity = await service.getCompanyIdentity();
      expect(identity.legalName).toBe(DEFAULT_COMPANY_IDENTITY.legalName);
      expect(identity.city).toBe(DEFAULT_COMPANY_IDENTITY.city);
    });

    it('fusionne une mise à jour partielle avec la valeur courante', async () => {
      prisma.applicationSetting.findUnique.mockResolvedValue({
        key: SETTINGS_KEYS.COMPANY_IDENTITY,
        value: { legalName: 'Société A', city: 'Rabat' },
      });

      const result = await service.setCompanyIdentity({ city: 'Marrakech' }, 'admin-1');

      expect(result.city).toBe('Marrakech');
      // La raison sociale déjà enregistrée ne doit pas être effacée par un
      // formulaire qui ne renvoie qu'un champ.
      expect(result.legalName).toBe('Société A');
      expect(prisma.applicationSetting.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ where: { key: SETTINGS_KEYS.COMPANY_IDENTITY } }),
      );
    });

    it('nettoie les espaces autour des valeurs enregistrées', async () => {
      const result = await service.setCompanyIdentity({ city: '  Fès  ' }, 'admin-1');
      expect(result.city).toBe('Fès');
    });
  });

  describe('chemin du logo', () => {
    it("retourne null si aucun logo n'est configuré", async () => {
      expect(await service.getCompanyLogoPath()).toBeNull();
    });

    it('retourne null si la clé a été vidée', async () => {
      prisma.applicationSetting.findUnique.mockResolvedValue({
        key: SETTINGS_KEYS.COMPANY_LOGO_PATH,
        value: '',
      });
      expect(await service.getCompanyLogoPath()).toBeNull();
    });

    it('retourne le chemin enregistré', async () => {
      prisma.applicationSetting.findUnique.mockResolvedValue({
        key: SETTINGS_KEYS.COMPANY_LOGO_PATH,
        value: 'branding/logo.png',
      });
      expect(await service.getCompanyLogoPath()).toBe('branding/logo.png');
    });
  });
});
