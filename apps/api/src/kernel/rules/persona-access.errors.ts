import type {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { badRequest, conflict, forbidden } from '#kernel/http/coded-errors';

export function repositoryCreateForbidden(): ForbiddenException {
  return forbidden(
    'REPOSITORY_CREATE_FORBIDDEN',
    'Developers create repositories inside a Project.',
  );
}

export function repositoryImportForbidden(): ForbiddenException {
  return forbidden(
    'REPOSITORY_IMPORT_FORBIDDEN',
    'Product owners and Developers add existing repositories.',
  );
}

export function projectCreateForbidden(): ForbiddenException {
  return forbidden(
    'PROJECT_CREATE_FORBIDDEN',
    'Product owners create Projects.',
  );
}

export function projectRequired(): BadRequestException {
  return badRequest(
    'PROJECT_REQUIRED',
    'Choose the Project this repository belongs to.',
  );
}

export function projectFeaturesRequired(
  deliveryProjectId: string,
): ConflictException {
  return conflict(
    'PROJECT_FEATURES_REQUIRED',
    'Your Product owner adds a Feature to this Project before repositories can be created in it.',
    { deliveryProjectId },
  );
}
