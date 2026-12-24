import { Module } from '@nestjs/common';
import { NumberingModule } from '../numbering/numbering.module';
import { PdfModule } from '../pdf/pdf.module';
import { StorageModule } from '../storage/storage.module';
import { SettingsModule } from '../settings/settings.module';
import { DocumentsService } from './documents.service';
import { SignedFilesService } from './signed-files.service';
import { DocumentsController } from './documents.controller';
import { DocumentVerifyController } from './document-verify.controller';

// Remarque : ce module ne dépend plus de JiraModule. En V1, la création de
// document repose exclusivement sur la saisie manuelle (voir
// DocumentsService). JiraModule reste disponible ailleurs dans l'application
// pour une future V2 (lecture seule), mais n'est plus sollicité ici.
@Module({
  imports: [NumberingModule, PdfModule, StorageModule, SettingsModule],
  controllers: [DocumentsController, DocumentVerifyController],
  providers: [DocumentsService, SignedFilesService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
