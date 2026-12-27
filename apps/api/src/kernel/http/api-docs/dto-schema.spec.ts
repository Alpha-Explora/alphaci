import 'reflect-metadata';

import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import { dtoSchemas } from './dto-schema';

class DocsColumnDto {
  @IsString()
  @MaxLength(40)
  name!: string;
}

class DocsBoardDto {
  @IsIn(['todo', 'done'])
  stage!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  position?: number;

  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => DocsColumnDto)
  columns!: DocsColumnDto[];

  @IsUUID('4', { each: true })
  people!: string[];

  @Matches(/^[a-z]+$/)
  slug!: string;
}

describe('dtoSchemas', () => {
  it('describes each field from the checks the server already runs', () => {
    const schemas = dtoSchemas();
    expect(schemas[DocsColumnDto.name]).toEqual({
      type: 'object',
      properties: { name: { type: 'string', maxLength: 40 } },
      required: ['name'],
    });
    expect(schemas[DocsBoardDto.name]).toEqual({
      type: 'object',
      properties: {
        stage: { enum: ['todo', 'done'] },
        position: { type: 'integer', minimum: 1 },
        columns: {
          type: 'array',
          maxItems: 12,
          items: { $ref: '#/components/schemas/DocsColumnDto' },
        },
        people: { type: 'array', items: { type: 'string', format: 'uuid' } },
        slug: { type: 'string', pattern: '^[a-z]+$' },
      },
      required: ['stage', 'columns', 'people', 'slug'],
    });
  });
});
