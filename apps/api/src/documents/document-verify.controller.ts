import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { DocumentsService } from './documents.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

/**
 * Route cible du QR code des documents : /documents/verify/:qrToken
 * Nécessite obligatoirement une connexion (JwtAuthGuard). Le QR code
 * n'encode qu'un token opaque, jamais d'information personnelle directement
 * lisible.
 */
@UseGuards(JwtAuthGuard)
@Controller('documents/verify')
export class DocumentVerifyController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get(':qrToken')
  verify(@Param('qrToken') qrToken: string) {
    return this.documentsService.getByQrToken(qrToken);
  }
}
