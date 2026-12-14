import { IsOptional, IsUUID } from 'class-validator';

export class DispatchProjectRunDto {
  @IsOptional()
  @IsUUID('4')
  projectId?: string;
}
