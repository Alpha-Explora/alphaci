import { ArrayMaxSize, IsArray, IsOptional, IsUUID } from 'class-validator';

export class UpdateQaChecklistProjectsDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('4', { each: true })
  add?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('4', { each: true })
  remove?: string[];
}
