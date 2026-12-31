import { IsDateString, IsOptional, IsString, MinLength } from 'class-validator';

export class SignedDocumentMetadataDto {
  @IsString()
  @MinLength(2)
  signerName: string;

  @IsOptional()
  @IsString()
  signerRole?: string;

  @IsDateString()
  signatureDate: string;
}
