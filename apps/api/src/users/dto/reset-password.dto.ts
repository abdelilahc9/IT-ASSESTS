import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PASSWORD_POLICY, PASSWORD_POLICY_MESSAGE } from './password-policy';

/**
 * Réinitialisation du mot de passe d'un compte par un administrateur.
 * La politique est strictement celle de la création : un mot de passe
 * réinitialisé ne doit pas pouvoir être plus faible qu'à l'origine.
 */
export class ResetPasswordDto {
  @IsString()
  @MinLength(12, { message: 'Le mot de passe doit contenir au moins 12 caractères.' })
  @MaxLength(128)
  @Matches(PASSWORD_POLICY, { message: PASSWORD_POLICY_MESSAGE })
  password: string;
}
