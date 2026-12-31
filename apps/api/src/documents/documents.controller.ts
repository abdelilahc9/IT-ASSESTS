import {
  Body,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { DocumentsService } from './documents.service';
import { SignedFilesService } from './signed-files.service';
import { CreateAffectationDto } from './dto/create-affectation.dto';
import { CreateDechargeDto } from './dto/create-decharge.dto';
import { CreateRemplacementDto } from './dto/create-remplacement.dto';
import { ListDocumentsQueryDto } from './dto/list-documents.query.dto';
import { CancelDocumentDto } from './dto/cancel-document.dto';
import { ApproveExceptionDto, CreateReminderDto } from './dto/document-note.dto';
import { SignedDocumentMetadataDto } from './dto/signed-document-metadata.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../auth/roles.enum';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { STORAGE_PROVIDER, IStorageProvider } from '../storage/storage-provider.interface';
import { Inject } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/audit-action.enum';

const AGENT_ROLES = [UserRole.ADMIN, UserRole.IT_MANAGER, UserRole.IT_AGENT];
const READ_ROLES = [UserRole.ADMIN, UserRole.IT_MANAGER, UserRole.IT_AGENT, UserRole.VIEWER];

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('documents')
export class DocumentsController {
  constructor(
    private readonly documentsService: DocumentsService,
    private readonly signedFilesService: SignedFilesService,
    private readonly auditService: AuditService,
    @Inject(STORAGE_PROVIDER) private readonly storageProvider: IStorageProvider,
  ) {}

  @Roles(...AGENT_ROLES)
  @Post('affectation')
  createAffectation(
    @Body() dto: CreateAffectationDto,
    @CurrentUser() user: AuthenticatedUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.documentsService.createAffectation(dto, user, idempotencyKey);
  }

  @Roles(...AGENT_ROLES)
  @Post('decharge')
  createDecharge(
    @Body() dto: CreateDechargeDto,
    @CurrentUser() user: AuthenticatedUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.documentsService.createDecharge(dto, user, idempotencyKey);
  }

  @Roles(...AGENT_ROLES)
  @Post('remplacement')
  createRemplacement(
    @Body() dto: CreateRemplacementDto,
    @CurrentUser() user: AuthenticatedUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.documentsService.createRemplacement(dto, user, idempotencyKey);
  }

  @Roles(...READ_ROLES)
  @Get()
  list(@Query() query: ListDocumentsQueryDto) {
    return this.documentsService.list(query);
  }

  @Roles(...READ_ROLES)
  @Get('work-queue')
  getWorkQueue() {
    return this.documentsService.getWorkQueue();
  }

  @Roles(...READ_ROLES)
  @Get('history')
  getOperationalHistory() {
    return this.documentsService.getOperationalHistory();
  }

  @Roles(...READ_ROLES)
  @Get(':id')
  async getOne(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const document = await this.documentsService.getByIdOrThrow(id, user);
    await this.auditService.record({
      userId: user.userId,
      action: AuditAction.VIEW_DOCUMENT,
      entityType: 'Document',
      entityId: id,
    });
    return document;
  }

  @Roles(...READ_ROLES)
  @Get(':id/download')
  async download(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const document = await this.documentsService.getByIdOrThrow(id, user);
    if (!document.originalPdfPath) {
      throw new NotFoundException('PDF non encore généré pour ce document.');
    }
    const buffer = await this.storageProvider.read(document.originalPdfPath);
    await this.auditService.record({
      userId: user.userId,
      action: AuditAction.DOWNLOAD_DOCUMENT,
      entityType: 'Document',
      entityId: id,
    });
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${document.reference}.pdf"`,
    });
    return new StreamableFile(buffer);
  }

  @Roles(...AGENT_ROLES)
  @Patch(':id/printed')
  markPrinted(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.documentsService.markPrinted(id, user);
  }

  @Roles(...AGENT_ROLES)
  @Post(':id/retry-pdf')
  retryPdfGeneration(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.documentsService.retryPdfGeneration(id, user);
  }

  @Roles(...AGENT_ROLES)
  @Patch(':id/waiting-signature')
  markWaitingSignature(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.documentsService.markWaitingSignature(id, user);
  }

  @Roles(...AGENT_ROLES)
  @Patch(':id/archive')
  markArchived(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.documentsService.markArchived(id, user);
  }

  @Roles(UserRole.ADMIN, UserRole.IT_MANAGER)
  @Patch(':id/items/:itemId/approve-exception')
  approveOffboardingException(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: ApproveExceptionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.documentsService.approveOffboardingException(id, itemId, dto.note, user);
  }

  @Roles(...AGENT_ROLES)
  @Post(':id/reminders')
  recordReminder(
    @Param('id') id: string,
    @Body() dto: CreateReminderDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.documentsService.recordReminder(id, dto.note, user);
  }

  @Roles(UserRole.ADMIN, UserRole.IT_MANAGER)
  @Patch(':id/cancel')
  cancel(
    @Param('id') id: string,
    @Body() dto: CancelDocumentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.documentsService.cancel(id, dto.reason, user);
  }

  @Roles(...AGENT_ROLES)
  @Post(':id/signed-file')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 15 * 1024 * 1024 }, // 15 Mo, revalidé par magic bytes dans le service
    }),
  )
  uploadSignedFile(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() metadata: SignedDocumentMetadataDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.signedFilesService.upload(
      id,
      {
        buffer: file.buffer,
        originalname: file.originalname,
        mimetype: file.mimetype,
        size: file.size,
      },
      metadata,
      user,
    );
  }
}
