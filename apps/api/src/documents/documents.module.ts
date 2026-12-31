import { Module } from '@nestjs/common';
import { NumberingModule } from '../numbering/numbering.module';
import { PdfModule } from '../pdf/pdf.module';
import { StorageModule } from '../storage/storage.module';
import { SettingsModule } from '../settings/settings.module';
import { JiraModule } from '../jira/jira.module';
import { DocumentsService } from './documents.service';
import { SignedFilesService } from './signed-files.service';
import { DocumentsController } from './documents.controller';
import { DocumentVerifyController } from './document-verify.controller';

// Jira est sollicité en lecture seule pour vérifier l'exhaustivité des
// checklists d'offboarding ; aucune écriture n'est envoyée vers Jira.
@Module({
  imports: [NumberingModule, PdfModule, StorageModule, SettingsModule, JiraModule],
  controllers: [DocumentsController, DocumentVerifyController],
  providers: [DocumentsService, SignedFilesService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
