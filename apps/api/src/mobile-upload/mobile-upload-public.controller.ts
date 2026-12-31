import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Request } from 'express';
import { Public } from '../auth/decorators/public.decorator';
import { MobileUploadService } from './mobile-upload.service';

const MAX_FILES = 20;

/**
 * Endpoints PUBLICS (sans JWT) utilisés depuis la page mobile ouverte par
 * un scan de QR code. La sécurité ne repose PAS sur une session
 * authentifiée mais uniquement sur la possession du token temporaire,
 * aléatoire, à usage unique, présenté en paramètre d'URL.
 *
 * Le rate limiting global (ThrottlerGuard, enregistré comme APP_GUARD dans
 * AppModule) s'applique déjà à cette route comme à toutes les autres, ce
 * qui limite les tentatives de brute force sur le chemin d'upload.
 */
@Public()
@Controller('mobile-upload')
export class MobileUploadPublicController {
  constructor(private readonly mobileUploadService: MobileUploadService) {}

  @Get(':token')
  async getContext(@Param('token') token: string) {
    return this.mobileUploadService.getUploadContext(token);
  }

  @Post(':token')
  @UseInterceptors(FilesInterceptor('files', MAX_FILES))
  async submit(
    @Param('token') token: string,
    @Body('signerName') signerName: string,
    @Body('signerRole') signerRole: string | undefined,
    @Body('signatureDate') signatureDate: string,
    @UploadedFiles() files: Express.Multer.File[],
    @Req() _req: Request,
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException('Aucun fichier reçu.');
    }
    return this.mobileUploadService.submit(
      token,
      files.map((file) => ({
        buffer: file.buffer,
        originalname: file.originalname,
        size: file.size,
      })),
      { signerName, signerRole, signatureDate },
    );
  }
}
