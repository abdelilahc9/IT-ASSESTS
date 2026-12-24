import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ReturnCondition } from '@prisma/client';
import { EmployeeSnapshotDto } from './employee-snapshot.dto';

// "MANQUANT" est une valeur historique conservée pour la compatibilité des
// anciens documents, mais n'est plus proposée dans les nouveaux formulaires
// (remplacée par PERDU). On la retire donc explicitement des valeurs
// acceptées pour la CRÉATION d'un nouveau document, sans la supprimer de
// l'enum Prisma.
const NEW_FORM_RETURN_CONDITIONS = [
  ReturnCondition.BON_ETAT,
  ReturnCondition.EN_PANNE,
  ReturnCondition.ENDOMMAGE,
  ReturnCondition.PERDU,
  ReturnCondition.AUTRE,
] as const;

export class DechargeMaterialItemDto {
  @IsString()
  @MinLength(1, { message: 'Le type de matériel est obligatoire.' })
  materialType: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @IsString()
  model?: string;

  @IsOptional()
  @IsString()
  assetTag?: string;

  @IsString()
  @MinLength(1, { message: 'Le numéro de série est obligatoire.' })
  serialNumber: string;

  @IsEnum(NEW_FORM_RETURN_CONDITIONS, {
    message: 'État de restitution invalide (Bon état / En panne / Endommagé / Perdu / Autre).',
  })
  returnCondition: ReturnCondition;

  @IsOptional()
  @IsString()
  comment?: string;
}

export class CreateDechargeDto {
  @ValidateNested()
  @Type(() => EmployeeSnapshotDto)
  employee: EmployeeSnapshotDto;

  @IsDateString()
  operationDate: string;

  // Offboarding = variante d'affichage d'une Décharge, pas un DocumentType
  // séparé.
  @IsOptional()
  @IsBoolean()
  isOffboarding?: boolean;

  @IsOptional()
  @IsString()
  comments?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Au moins un équipement restitué doit être ajouté.' })
  @ValidateNested({ each: true })
  @Type(() => DechargeMaterialItemDto)
  items: DechargeMaterialItemDto[];
}
