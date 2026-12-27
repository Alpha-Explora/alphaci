import { IsBoolean, IsOptional } from 'class-validator';

export class ArchiveDeliveryProjectDto {
  @IsOptional()
  @IsBoolean()
  archiveRepositories?: boolean;
}
