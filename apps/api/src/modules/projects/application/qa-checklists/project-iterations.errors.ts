import { NotFoundException } from '@nestjs/common';
import { badRequest, conflict, forbidden } from '#kernel/http/coded-errors';

export const iterationDelivered = (iterationNumber: number) =>
  conflict(
    'ITERATION_DELIVERED',
    `Iteration ${iterationNumber} was delivered. Start the next iteration to change this.`,
    { iterationNumber },
  );

export const iterationNotFound = () =>
  new NotFoundException('Iteration not found');

export const projectHasNoRepositories = () =>
  conflict(
    'PROJECT_HAS_NO_REPOSITORIES',
    'Add a repository to this Project first.',
  );

export const iterationActive = (iterationNumber: number) =>
  conflict(
    'ITERATION_ACTIVE',
    `Iteration ${iterationNumber} is still active. Deliver it before starting the next one.`,
    { iterationNumber },
  );

export const iterationCarryInvalid = (invalidIds: string[]) =>
  badRequest(
    'ITERATION_CARRY_INVALID',
    'Items are no longer carried over: a new iteration starts with an empty checklist.',
    { invalidIds },
  );

export const iterationGoalInvalid = () =>
  badRequest(
    'ITERATION_GOAL_INVALID',
    'The goal can be at most 120 characters.',
  );

export const iterationStartForbidden = () =>
  forbidden(
    'ITERATION_START_FORBIDDEN',
    'Product owners start the next iteration.',
  );
