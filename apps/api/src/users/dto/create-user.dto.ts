import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { UserRole } from '../../auth/roles.enum';
import { PASSWORD_POLICY, PASSWORD_POLICY_MESSAGE } from './password-policy';

export class CreateUserDto {
  /**
   * Normalisé en minuscules : la contrainte d'unicité Postgres est sensible
   * à la casse, « A@x.com » et « a@x.com » créeraient donc deux comptes
   * distincts pour une même personne.
   */
  @IsEmail({}, { message: 'Adresse email invalide.' })
  @MaxLength(180)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  email: string;

  @IsString()
  @MinLength(2, { message: 'Le nom affiché doit contenir au moins 2 caractères.' })
  @MaxLength(120)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  displayName: string;

  /**
   * La politique est appliquée ici, au seul point d'entrée de création : le
   * login se contente de comparer un hash bcrypt et n'empêche donc
   * techniquement aucun secret faible.
   */
  @IsString()
  @MinLength(12, { message: 'Le mot de passe doit contenir au moins 12 caractères.' })
  @MaxLength(128)
  @Matches(PASSWORD_POLICY, { message: PASSWORD_POLICY_MESSAGE })
  password: string;

  @IsEnum(UserRole, { message: 'Rôle inconnu.' })
  role: UserRole;
}
