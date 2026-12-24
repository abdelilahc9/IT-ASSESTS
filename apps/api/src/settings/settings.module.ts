import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { SettingsService } from './settings.service';
import { CompanyLogoService } from './company-logo.service';
import { SettingsController } from './settings.controller';

@Module({
  imports: [StorageModule],
  providers: [SettingsService, CompanyLogoService],
  controllers: [SettingsController],
  exports: [SettingsService, CompanyLogoService],
})
export class SettingsModule {}
