import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ReplacementReason } from '@prisma/client';
import { EmployeeSnapshotDto } from './employee-snapshot.dto';

export class ReplacementMaterialDto {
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
}

export class ReplacementItemDto {
  @ValidateNested()
  @Type(() => ReplacementMaterialDto)
  previous: ReplacementMaterialDto;

  @ValidateNested()
  @Type(() => ReplacementMaterialDto)
  replacement: ReplacementMaterialDto;

  @IsOptional()
  @IsString()
  comment?: string;
}

export class CreateRemplacementDto {
  @ValidateNested()
  @Type(() => EmployeeSnapshotDto)
  employee: EmployeeSnapshotDto;

  @IsDateString()
  operationDate: string;

  @IsEnum(ReplacementReason)
  replacementReason: ReplacementReason;

  @IsOptional()
  @IsString()
  comments?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Au moins une paire ancien/nouveau matériel doit être ajoutée.' })
  @ValidateNested({ each: true })
  @Type(() => ReplacementItemDto)
  items: ReplacementItemDto[];
}
