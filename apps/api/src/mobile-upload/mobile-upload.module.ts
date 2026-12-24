import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { PdfModule } from '../pdf/pdf.module';
import { MobileUploadTokenService } from './mobile-upload-token.service';
import { MobileUploadService } from './mobile-upload.service';
import { MobileUploadLinkController } from './mobile-upload-link.controller';
import { MobileUploadPublicController } from './mobile-upload-public.controller';

@Module({
  imports: [StorageModule, PdfModule],
  controllers: [MobileUploadLinkController, MobileUploadPublicController],
  providers: [MobileUploadTokenService, MobileUploadService],
})
export class MobileUploadModule {}
