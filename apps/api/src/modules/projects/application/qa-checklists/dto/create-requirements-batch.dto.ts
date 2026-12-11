import { Type } from 'class-transformer';
import { IsArray, IsString, ValidateNested } from 'class-validator';

import { RequirementDraftDto } from './create-requirement.dto';

export class CreateRequirementsBatchDto {
  @IsString()
  kind!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RequirementDraftDto)
  requirements!: RequirementDraftDto[];
}
