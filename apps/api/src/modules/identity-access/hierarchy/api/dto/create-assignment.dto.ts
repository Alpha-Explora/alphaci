import { IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateAssignmentDto {
  @IsString()
  @MinLength(1)
  userId: string = '';

  @IsOptional()
  @IsIn(['write'])
  accessLevel?: 'write';
}
