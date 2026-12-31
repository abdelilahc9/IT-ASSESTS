import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

/**
 * Informations utilisateur sélectionnées dans l'annuaire ou saisies en
 * secours. Les valeurs et l'identifiant externe sont figés sur le document.
 */
export class EmployeeSnapshotDto {
  @IsString()
  @MinLength(1, { message: 'Le nom est obligatoire.' })
  lastName: string;

  @IsString()
  @MinLength(1, { message: 'Le prénom est obligatoire.' })
  firstName: string;

  @IsOptional()
  @IsString()
  externalId?: string;

  @IsOptional()
  @IsString()
  employeeNumber?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Email invalide.' })
  email?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  jobTitle?: string;

  @IsOptional()
  @IsString()
  site?: string;
}
