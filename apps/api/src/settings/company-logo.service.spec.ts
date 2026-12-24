import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CompanyLogoService, MAX_LOGO_SIZE_BYTES } from './company-logo.service';
import { AuditAction } from '../audit/audit-action.enum';
import * as brandAssets from '../pdf/templates/brand-assets';

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const png = (extra = 'contenu') => Buffer.concat([PNG_HEADER, Buffer.from(extra)]);
const webp = () =>
  Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x10, 0, 0, 0]), Buffer.from('WEBPVP8 data')]);

/**
 * Le logo est imprimé sur des documents officiels et rendu par Puppeteer :
 * ces tests vérifient l'ordre de résolution des sources, l'invalidation du
 * cache et le rejet des fichiers dangereux ou falsifiés.
 */
describe('CompanyLogoService', () => {
  let settingsService: any;
  let storage: any;
  let auditService: any;
  let service: CompanyLogoService;
  let bundledSpy: jest.SpyInstance;

  beforeEach(() => {
    settingsService = {
      getCompanyLogoPath: jest.fn().mockResolvedValue(null),
      setCompanyLogoPath: jest.fn(),
      clearCompanyLogoPath: jest.fn(),
    };
    storage = {
      save: jest.fn(async ({ relativePath }: any) => ({ storagePath: relativePath })),
      read: jest.fn(),
      delete: jest.fn(),
    };
    auditService = { record: jest.fn() };
    bundledSpy = jest
      .spyOn(brandAssets, 'getCompanyLogoDataUrl')
      .mockReturnValue('data:image/svg+xml;base64,DEFAUT');
    service = new CompanyLogoService(settingsService, storage, auditService);
  });

  afterEach(() => bundledSpy.mockRestore());

  describe('résolution', () => {
    it('utilise en priorité le logo téléversé', async () => {
      settingsService.getCompanyLogoPath.mockResolvedValue('branding/logo.png');
      storage.read.mockResolvedValue(png());

      const url = await service.getLogoDataUrl();

      expect(url).toMatch(/^data:image\/png;base64,/);
      expect(bundledSpy).not.toHaveBeenCalled();
    });

    it("retombe sur le logo livré si aucun logo n'est configuré", async () => {
      expect(await service.getLogoDataUrl()).toBe('data:image/svg+xml;base64,DEFAUT');
    });

    it('retombe sur le logo livré si le fichier configuré est introuvable', async () => {
      // La génération d'un document ne doit jamais échouer à cause du logo.
      settingsService.getCompanyLogoPath.mockResolvedValue('branding/disparu.png');
      storage.read.mockRejectedValue(new NotFoundException());

      expect(await service.getLogoDataUrl()).toBe('data:image/svg+xml;base64,DEFAUT');
    });

    it('retombe sur le logo livré si le fichier configuré est altéré', async () => {
      settingsService.getCompanyLogoPath.mockResolvedValue('branding/logo.png');
      storage.read.mockResolvedValue(Buffer.from('pas une image'));

      expect(await service.getLogoDataUrl()).toBe('data:image/svg+xml;base64,DEFAUT');
    });

    it('renvoie null sans aucune source, pour le repli typographique', async () => {
      bundledSpy.mockReturnValue(null);
      expect(await service.getLogoDataUrl()).toBeNull();
    });

    it("met en cache le résultat jusqu'à invalidation", async () => {
      await service.getLogoDataUrl();
      await service.getLogoDataUrl();
      expect(settingsService.getCompanyLogoPath).toHaveBeenCalledTimes(1);

      service.invalidateCache();
      await service.getLogoDataUrl();
      expect(settingsService.getCompanyLogoPath).toHaveBeenCalledTimes(2);
    });
  });

  describe('upload', () => {
    it('enregistre un PNG sous un nom généré côté serveur', async () => {
      const result = await service.upload({ buffer: png(), size: 20 }, 'admin-1');

      expect(result.mimeType).toBe('image/png');
      const savedPath = storage.save.mock.calls[0][0].relativePath;
      expect(savedPath).toMatch(/^branding\/logo-\d+-[0-9a-f]{8}\.png$/);
      expect(settingsService.setCompanyLogoPath).toHaveBeenCalledWith(savedPath, 'admin-1');
    });

    it('accepte le WebP', async () => {
      const result = await service.upload({ buffer: webp(), size: 20 }, 'admin-1');
      expect(result.mimeType).toBe('image/webp');
    });

    it('invalide le cache pour que le nouveau logo serve immédiatement', async () => {
      await service.getLogoDataUrl(); // logo par défaut mis en cache
      settingsService.getCompanyLogoPath.mockResolvedValue('branding/nouveau.png');
      storage.read.mockResolvedValue(png());

      await service.upload({ buffer: png(), size: 20 }, 'admin-1');

      expect(await service.getLogoDataUrl()).toMatch(/^data:image\/png/);
    });

    it("supprime l'ancien fichier après l'enregistrement du nouveau chemin", async () => {
      settingsService.getCompanyLogoPath.mockResolvedValue('branding/ancien.png');
      const order: string[] = [];
      settingsService.setCompanyLogoPath.mockImplementation(async () => order.push('set'));
      storage.delete.mockImplementation(async () => order.push('delete'));

      await service.upload({ buffer: png(), size: 20 }, 'admin-1');

      expect(storage.delete).toHaveBeenCalledWith('branding/ancien.png');
      expect(order).toEqual(['set', 'delete']);
    });

    it('rejette un fichier au type falsifié (texte nommé .png)', async () => {
      await expect(
        service.upload({ buffer: Buffer.from('juste du texte'), size: 14 }, 'admin-1'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(storage.save).not.toHaveBeenCalled();
    });

    it('rejette le SVG, qui peut embarquer des scripts', async () => {
      const svg = Buffer.from('<?xml version="1.0"?><svg><script>alert(1)</script></svg>');

      await expect(service.upload({ buffer: svg, size: svg.length }, 'admin-1')).rejects.toThrow(
        /SVG/,
      );
      expect(storage.save).not.toHaveBeenCalled();
    });

    it('rejette un fichier au-delà de 2 Mo', async () => {
      await expect(
        service.upload({ buffer: png(), size: MAX_LOGO_SIZE_BYTES + 1 }, 'admin-1'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('journalise le type et la taille, sans le contenu', async () => {
      await service.upload({ buffer: png('SECRET-CONTENU'), size: 22 }, 'admin-1');

      const entry = auditService.record.mock.calls[0][0];
      expect(entry.action).toBe(AuditAction.CONFIGURATION_CHANGE);
      expect(entry.entityId).toBe('pdf.company.logoPath');
      expect(entry.metadata).toEqual(
        expect.objectContaining({ mimeType: 'image/png', sizeBytes: 22 }),
      );
      expect(JSON.stringify(entry)).not.toContain('SECRET-CONTENU');
    });
  });

  describe('reset', () => {
    it('revient au logo par défaut et supprime le fichier téléversé', async () => {
      settingsService.getCompanyLogoPath.mockResolvedValue('branding/logo.png');

      await service.reset('admin-1');

      expect(settingsService.clearCompanyLogoPath).toHaveBeenCalledWith('admin-1');
      expect(storage.delete).toHaveBeenCalledWith('branding/logo.png');
    });

    it('invalide le cache', async () => {
      settingsService.getCompanyLogoPath.mockResolvedValue('branding/logo.png');
      storage.read.mockResolvedValue(png());
      expect(await service.getLogoDataUrl()).toMatch(/^data:image\/png/);

      await service.reset('admin-1');
      settingsService.getCompanyLogoPath.mockResolvedValue(null);

      expect(await service.getLogoDataUrl()).toBe('data:image/svg+xml;base64,DEFAUT');
    });
  });

  it("renvoie 404 pour l'aperçu si aucun logo n'est téléversé", async () => {
    await expect(service.getConfiguredLogoOrThrow()).rejects.toBeInstanceOf(NotFoundException);
  });
});
