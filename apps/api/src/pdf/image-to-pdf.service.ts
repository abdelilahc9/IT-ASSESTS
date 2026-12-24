import { BadRequestException, Injectable } from '@nestjs/common';
import { PDFDocument } from 'pdf-lib';

export interface ImageInput {
  buffer: Buffer;
  mimeType: 'image/jpeg' | 'image/png';
}

// Marge en points (1 pt = 1/72 pouce) autour de chaque image sur la page A4,
// pour garder un rendu propre et lisible à l'impression.
const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;
const MARGIN_PT = 24;

/**
 * Convertit une ou plusieurs photos (JPEG/PNG) en un unique PDF, en
 * conservant l'ordre d'envoi, l'orientation et un ratio d'aspect correct
 * (pas de recadrage ni de déformation qui nuirait à la lisibilité d'une
 * signature).
 *
 * Utilisé pour le scan smartphone (§20 du cahier des charges) : plusieurs
 * photos de la copie IT signée sont assemblées en un seul
 * "<REFERENCE>_SIGNED.pdf".
 */
@Injectable()
export class ImageToPdfService {
  async convertImagesToPdf(images: ImageInput[]): Promise<Buffer> {
    if (images.length === 0) {
      throw new BadRequestException('Aucune image à convertir.');
    }

    const pdfDoc = await PDFDocument.create();

    for (const image of images) {
      let embedded;
      try {
        embedded =
          image.mimeType === 'image/png'
            ? await pdfDoc.embedPng(image.buffer)
            : await pdfDoc.embedJpg(image.buffer);
      } catch {
        throw new BadRequestException(
          'Une des images envoyées est invalide ou corrompue et ne peut pas être convertie en PDF.',
        );
      }

      const page = pdfDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
      const maxWidth = A4_WIDTH_PT - MARGIN_PT * 2;
      const maxHeight = A4_HEIGHT_PT - MARGIN_PT * 2;

      // Redimensionnement proportionnel (jamais de déformation) pour que
      // l'image tienne entièrement dans la zone imprimable de la page.
      const scale = Math.min(maxWidth / embedded.width, maxHeight / embedded.height, 1);
      const drawWidth = embedded.width * scale;
      const drawHeight = embedded.height * scale;

      page.drawImage(embedded, {
        x: (A4_WIDTH_PT - drawWidth) / 2,
        y: (A4_HEIGHT_PT - drawHeight) / 2,
        width: drawWidth,
        height: drawHeight,
      });
    }

    const bytes = await pdfDoc.save();
    return Buffer.from(bytes);
  }
}
