import { IsString, MinLength } from 'class-validator';

export class CancelDocumentDto {
  @IsString()
  @MinLength(3, { message: "Le motif d'annulation doit être explicite (3 caractères minimum)." })
  reason: string;
}
