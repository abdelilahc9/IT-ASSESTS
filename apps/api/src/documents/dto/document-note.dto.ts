import { IsOptional, IsString, MinLength } from 'class-validator';

export class CreateReminderDto {
  @IsString()
  @MinLength(1)
  note: string;
}

export class ApproveExceptionDto {
  @IsOptional()
  @IsString()
  note?: string;
}
