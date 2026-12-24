import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * Identité société imprimée sur les documents.
 *
 * Tous les champs sont optionnels : le service fusionne l'entrée avec la
 * valeur courante, ce qui permet de corriger une seule ligne sans renvoyer
 * l'ensemble du formulaire. `ValidationPipe` étant en `forbidNonWhitelisted`,
 * un champ inconnu est rejeté en 400.
 */
export class UpdateCompanyIdentityDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'La raison sociale ne peut pas être vide.' })
  @MaxLength(200)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  legalName?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(250)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  addressLine?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  phoneLine?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  faxLine?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  legalMentions?: string;

  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'La ville ne peut pas être vide.' })
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  city?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  serviceName?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  servicePhone?: string;
}
