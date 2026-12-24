import { Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MobileUploadTokenService } from './mobile-upload-token.service';
import { QrCodeService } from '../pdf/qr-code.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../auth/roles.enum';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';

/**
 * Endpoint authentifié (technicien connecté sur son PC) permettant de
 * générer un lien + QR code temporaire de scan smartphone pour un document.
 */
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('documents')
export class MobileUploadLinkController {
  constructor(
    private readonly tokenService: MobileUploadTokenService,
    private readonly qrCodeService: QrCodeService,
    private readonly configService: ConfigService,
  ) {}

  @Roles(UserRole.ADMIN, UserRole.IT_MANAGER, UserRole.IT_AGENT)
  @Post(':id/mobile-upload-link')
  async createLink(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const { token, expiresAt } = await this.tokenService.createToken(id, user.userId);

    // URL configurable, jamais d'IP en dur : APP_PUBLIC_LOCAL_URL doit être
    // atteignable depuis le smartphone du technicien sur le réseau
    // professionnel (voir docs/mobile-upload-network.md).
    const publicBaseUrl = this.configService.get<string>(
      'APP_PUBLIC_LOCAL_URL',
      this.configService.get<string>('APP_URL', 'http://localhost:3001'),
    );
    const uploadUrl = `${publicBaseUrl.replace(/\/$/, '')}/mobile-upload/${token}`;
    const qrCodeDataUrl = await this.qrCodeService.generateDataUrlForUrl(uploadUrl);

    return { uploadUrl, qrCodeDataUrl, expiresAt };
  }
}
