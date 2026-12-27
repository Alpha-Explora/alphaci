import type { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  SwaggerModule,
  type OpenAPIObject,
} from '@nestjs/swagger';

import { dtoSchemas } from './dto-schema';

const DESCRIPTION = [
  'The API behind the AlphaCI web app.',
  '**Names.** A `delivery-project` is what the app calls a Project. A `project` is one repository that AlphaCI tracks inside it. A `requirement` is a Feature, and its `items` are the stories. A `deployment-target` is a hosting service.',
  '**Errors.** Every refusal carries a stable `code` for programs and a `message` for people.',
  '**Answers.** Response types are in `packages/api-contracts`, which the web app uses too.',
].join('\n\n');

export function createApiDocument(app: INestApplication): OpenAPIObject {
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('AlphaCI API')
      .setDescription(DESCRIPTION)
      .setVersion('1')
      .build(),
    { autoTagControllers: true },
  );
  return {
    ...document,
    components: {
      ...document.components,
      schemas: {
        ...document.components?.schemas,
        ...(dtoSchemas() as NonNullable<
          OpenAPIObject['components']
        >['schemas']),
      },
    },
  };
}
