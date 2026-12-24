import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  Post,
  Put,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SettingsService, ENGAGEMENT_TEXT_KEYS } from './settings.service';
import { CompanyLogoService, MAX_LOGO_SIZE_BYTES } from './company-logo.service';
import { UpdateSettingDto } from './dto/update-setting.dto';
import { UpdateCompanyIdentityDto } from './dto/update-company-identity.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../auth/roles.enum';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/audit-action.enum';

const READ_ROLES = [
  UserRole.ADMIN,
  UserRole.IT_MANAGER,
  UserRole.IT_AGENT,
  UserRole.VIEWER,
] as const;

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('settings')
export class SettingsController {
  constructor(
    private readonly settingsService: SettingsService,
    private readonly companyLogoService: CompanyLogoService,
    private readonly auditService: AuditService,
  ) {}

  @Roles(...READ_ROLES)
  @Get('documents/engagement-texts')
  getEngagementTexts() {
    return this.settingsService.getAllEngagementTexts();
  }

  @Roles(UserRole.ADMIN)
  @Put('documents/engagement-texts/:key')
  async updateEngagementText(
    @Param('key') key: string,
    @Body() dto: UpdateSettingDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    // Seules les clés de texte libre sont acceptées : sans ce filtre, cette
    // route permettrait d'écraser l'identité société (objet JSON) ou le
    // chemin du logo par une simple chaîne.
    if (!ENGAGEMENT_TEXT_KEYS.includes(key as (typeof ENGAGEMENT_TEXT_KEYS)[number])) {
      throw new BadRequestException('Clé de paramètre inconnue.');
    }
    await this.settingsService.setText(key, dto.text, user.userId);
    await this.auditService.record({
      userId: user.userId,
      action: AuditAction.CONFIGURATION_CHANGE,
      entityType: 'ApplicationSetting',
      entityId: key,
    });
    return { key, text: dto.text };
  }

  @Roles(...READ_ROLES)
  @Get('company-identity')
  getCompanyIdentity() {
    return this.settingsService.getCompanyIdentity();
  }

  @Roles(UserRole.ADMIN)
  @Put('company-identity')
  async updateCompanyIdentity(
    @Body() dto: UpdateCompanyIdentityDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ipAddress: string,
  ) {
    const identity = await this.settingsService.setCompanyIdentity(dto, user.userId);
    await this.auditService.record({
      userId: user.userId,
      action: AuditAction.CONFIGURATION_CHANGE,
      entityType: 'ApplicationSetting',
      entityId: 'pdf.company.identity',
      ipAddress,
      metadata: { fields: Object.keys(dto) },
    });
    return identity;
  }

  /** Aperçu du logo téléversé. 404 si le logo par défaut est utilisé. */
  @Roles(...READ_ROLES)
  @Get('company-logo')
  async getCompanyLogo(): Promise<StreamableFile> {
    const { buffer, mimeType } = await this.companyLogoService.getConfiguredLogoOrThrow();
    return new StreamableFile(buffer, { type: mimeType, length: buffer.length });
  }

  @Roles(UserRole.ADMIN)
  @Post('company-logo')
  @UseInterceptors(
    // Multer coupe le flux au-delà de la limite (413) : un fichier énorme
    // n'est jamais chargé entièrement en mémoire. Le service revérifie.
    FileInterceptor('file', { limits: { fileSize: MAX_LOGO_SIZE_BYTES } }),
  )
  uploadCompanyLogo(
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ipAddress: string,
  ) {
    if (!file) {
      throw new BadRequestException('Aucun fichier reçu (champ « file » attendu).');
    }
    return this.companyLogoService.upload(
      { buffer: file.buffer, size: file.size },
      user.userId,
      ipAddress,
    );
  }

  @Roles(UserRole.ADMIN)
  @Delete('company-logo')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resetCompanyLogo(@CurrentUser() user: AuthenticatedUser, @Ip() ipAddress: string) {
    await this.companyLogoService.reset(user.userId, ipAddress);
  }
}
