import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { EmployeeSnapshotDto } from './employee-snapshot.dto';

/**
 * Une ligne de matériel saisie manuellement (V1). Aucune dépendance à Jira :
 * toutes les informations viennent directement du formulaire du technicien.
 */
export class MaterialItemDto {
  @IsOptional()
  @IsString()
  jiraAssetId?: string;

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

  @IsOptional()
  @IsString()
  comment?: string;
}

export class CreateAffectationDto {
  @ValidateNested()
  @Type(() => EmployeeSnapshotDto)
  employee: EmployeeSnapshotDto;

  @IsDateString()
  operationDate: string;

  @IsOptional()
  @IsString()
  comments?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Au moins un équipement doit être ajouté.' })
  @ValidateNested({ each: true })
  @Type(() => MaterialItemDto)
  items: MaterialItemDto[];
}
