import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { UserRole } from '../../auth/roles.enum';

/**
 * Modification d'un compte existant. Tous les champs sont optionnels : seuls
 * ceux transmis sont modifiés, ce qui évite qu'un formulaire partiel écrase
 * des valeurs qu'il n'affichait pas.
 *
 * Le mot de passe est délibérément absent : il passe par une route dédiée,
 * afin qu'une réinitialisation ne puisse pas se produire par effet de bord
 * d'une simple correction de nom.
 */
export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(2, { message: 'Le nom affiché doit contenir au moins 2 caractères.' })
  @MaxLength(120)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  displayName?: string;

  /** Normalisé en minuscules, comme à la création, pour rester cohérent avec le login. */
  @IsOptional()
  @IsEmail({}, { message: 'Adresse email invalide.' })
  @MaxLength(180)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  email?: string;

  @IsOptional()
  @IsEnum(UserRole, { message: 'Rôle inconnu.' })
  role?: UserRole;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
