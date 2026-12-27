import { IsUUID, ValidateIf } from 'class-validator';

export class SetDevLeadDto {
  @ValidateIf((dto: SetDevLeadDto) => dto.userId !== null)
  @IsUUID()
  userId!: string | null;
}
