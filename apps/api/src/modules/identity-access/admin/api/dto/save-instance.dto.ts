import type { SaveInstanceRequest } from '@alphaci/api-contracts';
import { IsString, Length, Matches, MaxLength } from 'class-validator';

export class SaveInstanceDto implements SaveInstanceRequest {
  @IsString()
  @Length(1, 60)
  @Matches(/\S/)
  name!: string;

  @IsString()
  @MaxLength(300)
  url!: string;
}
