import { IsBoolean, IsOptional, IsUUID } from 'class-validator';

export class MoveRepositoryDto {
  @IsUUID()
  deliveryProjectId!: string;

  @IsOptional()
  @IsBoolean()
  confirmAccessChange?: boolean;
}
