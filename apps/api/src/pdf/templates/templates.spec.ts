import { renderAffectationHtml } from './affectation.template';
import { renderDechargeHtml } from './decharge.template';
import { renderRemplacementHtml } from './remplacement.template';
import { escapeHtml, renderLegalFooterTemplate } from './layout';
import { DEFAULT_COMPANY_IDENTITY, CompanyIdentity } from './company-identity';

/**
 * La raison sociale par défaut contient une apostrophe, échappée en `&#39;`
 * dans le HTML rendu. Les assertions passent donc par `escapeHtml` plutôt que
 * par des chaînes brutes, sinon elles échoueraient à tort.
 */
const DEFAULT_LEGAL_NAME_HTML = escapeHtml(DEFAULT_COMPANY_IDENTITY.legalName);

/**
 * Ces templates reproduisent le modèle Word officiel « Fiche Affectation ».
 * L'identité société étant devenue configurable, ces tests vérifient d'une
 * part que le rendu par défaut est inchangé, d'autre part qu'une identité
 * personnalisée est bien reflétée partout où elle apparaît.
 */
describe('templates PDF', () => {
  const baseParams = {
    reference: 'AFF-2026-000001',
    operationDateLabel: '01/09/2026',
    employeeName: 'DUPONT Jean',
    technicianName: 'Agent IT',
    engagementText: "Texte d'engagement.",
    qrCodeDataUrl: 'data:image/png;base64,AAAA',
    companyIdentity: DEFAULT_COMPANY_IDENTITY,
    logoDataUrl: null,
  };

  const affectationItems = [
    { assetType: 'Ordinateur portable', model: 'Latitude 5540', serialNumber: 'SN123' },
  ];

  const customIdentity: CompanyIdentity = {
    legalName: 'Compagnie de Test',
    addressLine: '12 rue des Essais - CASABLANCA',
    phoneLine: '+212 100 000 000',
    faxLine: '+212 100 000 001',
    legalMentions: 'RC 000000 - IF 000000',
    city: 'Agadir',
    serviceName: 'Direction Informatique',
    servicePhone: '+212 100 000 002',
  };

  describe('rendu par défaut', () => {
    it("conserve la raison sociale et la ville du modèle Word dans l'affectation", () => {
      const html = renderAffectationHtml({ ...baseParams, items: affectationItems });

      expect(html).toContain(DEFAULT_LEGAL_NAME_HTML);
      expect(html).toContain('Fait à Casablanca en deux exemplaires.');
      expect(html).toContain('Aviser le Service IT');
      expect(html).toContain('Fiche Affectation');
    });

    it('conserve les mentions légales du modèle Word dans le pied de page', () => {
      const footer = renderLegalFooterTemplate(DEFAULT_COMPANY_IDENTITY);

      expect(footer).toContain(DEFAULT_LEGAL_NAME_HTML);
      expect(footer).toContain('4, Lotissement La Colline, Sidi Maârouf - 20190 CASABLANCA');
      expect(footer).toContain('RC 145387');
      // La pagination Puppeteer doit rester intacte.
      expect(footer).toContain('class="pageNumber"');
      expect(footer).toContain('class="totalPages"');
    });
  });

  describe('identité personnalisée', () => {
    it("remplace la raison sociale et la ville dans l'affectation", () => {
      const html = renderAffectationHtml({
        ...baseParams,
        companyIdentity: customIdentity,
        items: affectationItems,
      });

      expect(html).toContain('Compagnie de Test');
      expect(html).toContain('Fait à Agadir en deux exemplaires.');
      expect(html).toContain('Aviser le Direction Informatique');
      expect(html).not.toContain(DEFAULT_LEGAL_NAME_HTML);
    });

    it('remplace la raison sociale dans la décharge', () => {
      const html = renderDechargeHtml({
        ...baseParams,
        companyIdentity: customIdentity,
        items: [
          {
            assetType: 'Ordinateur portable',
            model: 'Latitude 5540',
            serialNumber: 'SN123',
            returnCondition: 'Bon état',
          },
        ],
      });

      expect(html).toContain('Compagnie de Test');
      expect(html).toContain('Fait à Agadir en deux exemplaires.');
    });

    it('distingue un équipement non restitué dans un offboarding', () => {
      const html = renderDechargeHtml({
        ...baseParams,
        isOffboarding: true,
        items: [
          {
            assetType: 'Ordinateur portable',
            model: 'Latitude 5540',
            serialNumber: 'SN123',
            returnCondition: '-',
            returnDisposition: 'NOT_RETURNED',
            comment: 'Équipement perdu',
          },
        ],
      });

      expect(html).toContain('Non restitué');
      expect(html).toContain('Équipement perdu');
      expect(html).toContain('dans le cadre de mon départ');
    });

    it('remplace la raison sociale dans le remplacement', () => {
      const html = renderRemplacementHtml({
        ...baseParams,
        companyIdentity: customIdentity,
        replacementReason: 'Panne',
        items: [
          {
            assetType: 'Ordinateur portable',
            previousLabel: 'Latitude 5400',
            previousSerialNumber: 'SN000',
            newLabel: 'Latitude 5540',
            newSerialNumber: 'SN123',
          },
        ],
      });

      expect(html).toContain('Compagnie de Test');
      expect(html).toContain('Fait à Agadir en deux exemplaires.');
    });

    it('reflète la nouvelle identité dans le pied de page légal', () => {
      const footer = renderLegalFooterTemplate(customIdentity);

      expect(footer).toContain('Compagnie de Test');
      expect(footer).toContain('12 rue des Essais - CASABLANCA');
      expect(footer).toContain('RC 000000 - IF 000000');
      expect(footer).not.toContain('RC 145387');
    });
  });

  describe('logo', () => {
    it('inline le logo fourni en data URI', () => {
      const html = renderAffectationHtml({
        ...baseParams,
        logoDataUrl: 'data:image/png;base64,LOGO',
        items: affectationItems,
      });

      expect(html).toContain('src="data:image/png;base64,LOGO"');
      expect(html).toContain('class="logo"');
    });

    it("retombe sur un bloc typographique en l'absence de logo", () => {
      // Un document doit toujours pouvoir être généré, même sans logo.
      const html = renderAffectationHtml({
        ...baseParams,
        logoDataUrl: null,
        items: affectationItems,
      });

      expect(html).toContain('logo-fallback');
      expect(html).toContain(DEFAULT_LEGAL_NAME_HTML);
    });
  });

  it("échappe le HTML de l'identité pour éviter une injection dans le PDF", () => {
    const html = renderAffectationHtml({
      ...baseParams,
      companyIdentity: { ...customIdentity, city: '<script>alert(1)</script>' },
      items: affectationItems,
    });

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });
});
