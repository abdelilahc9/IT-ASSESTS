import { Transform } from 'class-transformer';
import { IsEmail, IsString, MinLength } from 'class-validator';

export class LoginDto {
  /**
   * Normalisé en minuscules pour correspondre au stockage : les comptes sont
   * enregistrés en minuscules à la création, or `findUnique` sur `email` est
   * sensible à la casse. Sans cette transformation, saisir « Nom@Domaine.com »
   * au lieu de « nom@domaine.com » échouerait à la connexion.
   */
  @IsEmail()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  email: string;

  @IsString()
  @MinLength(1)
  password: string;
}
