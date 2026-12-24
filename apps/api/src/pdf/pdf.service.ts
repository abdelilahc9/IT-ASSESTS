import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import puppeteer, { Browser, PDFOptions } from 'puppeteer';

export interface RenderPdfOptions {
  /**
   * Pied de page répété sur chaque page (mentions légales + pagination).
   * Doit être du HTML entièrement inline : Puppeteer le rend dans un
   * contexte isolé, sans accès au CSS du document.
   */
  footerHtml?: string;
  /** En-tête répété sur chaque page. Mêmes contraintes que footerHtml. */
  headerHtml?: string;
}

/**
 * Marges A4 du document. La marge basse est volontairement large pour
 * laisser place au pied de page légal (adresse, téléphones, mentions
 * RC/Patente/IF/CNSS et pagination) sans chevaucher le contenu.
 */
const PAGE_MARGIN = {
  top: '14mm',
  bottom: '30mm',
  left: '14mm',
  right: '14mm',
} as const;

const PAGE_MARGIN_WITHOUT_FOOTER = {
  top: '14mm',
  bottom: '14mm',
  left: '14mm',
  right: '14mm',
} as const;

/**
 * Rendu PDF côté serveur à partir de templates HTML/CSS, via Chromium
 * headless (Puppeteer). Un unique navigateur est conservé en mémoire et
 * réutilisé entre les générations pour limiter le coût de démarrage.
 */
@Injectable()
export class PdfService implements OnModuleDestroy {
  private readonly logger = new Logger(PdfService.name);
  private browserPromise: Promise<Browser> | null = null;

  private async getBrowser(): Promise<Browser> {
    if (!this.browserPromise) {
      this.browserPromise = puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
    }
    return this.browserPromise;
  }

  async renderHtmlToPdf(html: string, options: RenderPdfOptions = {}): Promise<Buffer> {
    const browser = await this.getBrowser();
    const page = await browser.newPage();
    try {
      await page.setContent(html, { waitUntil: 'networkidle0' });

      const hasChrome = Boolean(options.footerHtml || options.headerHtml);

      const pdfOptions: PDFOptions = {
        format: 'A4',
        printBackground: true,
        margin: hasChrome ? PAGE_MARGIN : PAGE_MARGIN_WITHOUT_FOOTER,
      };

      if (hasChrome) {
        pdfOptions.displayHeaderFooter = true;
        // Puppeteer impose un gabarit par défaut (titre / URL) dès que
        // displayHeaderFooter est actif : on neutralise explicitement celui
        // qui n'est pas fourni pour éviter tout artefact à l'impression.
        pdfOptions.headerTemplate = options.headerHtml ?? '<span></span>';
        pdfOptions.footerTemplate = options.footerHtml ?? '<span></span>';
      }

      const pdfBuffer = await page.pdf(pdfOptions);
      return Buffer.from(pdfBuffer);
    } finally {
      await page.close();
    }
  }

  async onModuleDestroy() {
    if (this.browserPromise) {
      const browser = await this.browserPromise;
      await browser.close();
      this.logger.log('Navigateur Puppeteer fermé.');
    }
  }
}
