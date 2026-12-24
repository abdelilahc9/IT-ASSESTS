import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

/**
 * Informations utilisateur saisies manuellement dans le wizard (V1).
 * Ces valeurs sont figées en snapshot sur le Document au moment de la
 * création : elles ne sont jamais recalculées ni resynchronisées depuis une
 * source externe après coup (même si Jira est branché plus tard, un
 * document déjà créé garde ses propres snapshots).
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
