import { Module } from '@nestjs/common';
import { PdfService } from './pdf.service';
import { QrCodeService } from './qr-code.service';
import { ImageToPdfService } from './image-to-pdf.service';

@Module({
  providers: [PdfService, QrCodeService, ImageToPdfService],
  exports: [PdfService, QrCodeService, ImageToPdfService],
})
export class PdfModule {}
