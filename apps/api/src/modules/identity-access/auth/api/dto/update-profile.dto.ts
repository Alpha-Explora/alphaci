import { IsString, MaxLength, ValidateIf } from 'class-validator';
import type { UpdateProfileRequest } from '@alphaci/api-contracts';

export class UpdateProfileDto implements UpdateProfileRequest {
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(200)
  name!: string | null;
}
