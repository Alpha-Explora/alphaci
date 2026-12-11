import { IsUUID } from 'class-validator';

export class AddDeliveryProjectMemberDto {
  @IsUUID()
  userId: string = '';
}
