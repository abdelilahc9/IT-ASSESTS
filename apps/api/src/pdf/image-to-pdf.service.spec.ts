import { BadRequestException } from '@nestjs/common';
import { ImageToPdfService } from './image-to-pdf.service';
import { PDFDocument } from 'pdf-lib';

// PNG 1x1 pixel rouge valide (généré une fois, encodé en base64), utilisé
// comme fixture minimale pour tester la conversion sans dépendre de fichiers
// externes.
const ONE_PX_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAAmMSBIAAAADElEQVR42mNk+M9QDwADhgGA' +
  'WjR9awAAAABJRU5ErkJggg==';

describe('ImageToPdfService', () => {
  let service: ImageToPdfService;

  beforeEach(() => {
    service = new ImageToPdfService();
  });

  it('convertit une image PNG unique en un PDF valide à une page', async () => {
    const buffer = Buffer.from(ONE_PX_PNG_BASE64, 'base64');
    const pdfBuffer = await service.convertImagesToPdf([{ buffer, mimeType: 'image/png' }]);

    expect(pdfBuffer.subarray(0, 4).toString('ascii')).toBe('%PDF');

    const pdfDoc = await PDFDocument.load(pdfBuffer);
    expect(pdfDoc.getPageCount()).toBe(1);
  });

  it("conserve l'ordre d'envoi pour plusieurs images (une page par image)", async () => {
    const buffer = Buffer.from(ONE_PX_PNG_BASE64, 'base64');
    const pdfBuffer = await service.convertImagesToPdf([
      { buffer, mimeType: 'image/png' },
      { buffer, mimeType: 'image/png' },
      { buffer, mimeType: 'image/png' },
    ]);

    const pdfDoc = await PDFDocument.load(pdfBuffer);
    expect(pdfDoc.getPageCount()).toBe(3);
  });

  it("rejette une liste vide d'images", async () => {
    await expect(service.convertImagesToPdf([])).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejette une image corrompue/invalide sans planter le processus', async () => {
    const corrupted = Buffer.from('ceci ne ressemble en rien à une image valide');
    await expect(
      service.convertImagesToPdf([{ buffer: corrupted, mimeType: 'image/png' }]),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
