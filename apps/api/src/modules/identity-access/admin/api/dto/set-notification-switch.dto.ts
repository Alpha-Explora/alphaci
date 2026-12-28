import { IsBoolean } from 'class-validator';

export class SetNotificationSwitchDto {
  @IsBoolean()
  enabled!: boolean;
}
