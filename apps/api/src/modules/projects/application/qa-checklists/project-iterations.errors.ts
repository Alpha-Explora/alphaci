import { NotFoundException } from '@nestjs/common';
import { badRequest, conflict, forbidden } from '#kernel/http/coded-errors';

/**
 * Coded errors for Project Iterations, same body shape as qa-errors.ts:
 * `{ statusCode, error, code, message, ...extra }`.
 */

/** A write against a delivered Iteration (every Project-scoped QA write). */
export const iterationDelivered = (iterationNumber: number) =>
  conflict(
    'ITERATION_DELIVERED',
    `Iteration ${iterationNumber} was delivered. Start the next iteration to change this.`,
    { iterationNumber },
  );

export const iterationNotFound = () =>
  new NotFoundException('Iteration not found');

/** Merge all repositories on a Project that has no linked repository (P11). */
export const projectHasNoRepositories = () =>
  conflict(
    'PROJECT_HAS_NO_REPOSITORIES',
    'Add a repository to this Project first.',
  );

/** Start the next Iteration while one is still active (also a lost race). */
export const iterationActive = (iterationNumber: number) =>
  conflict(
    'ITERATION_ACTIVE',
    `Iteration ${iterationNumber} is still active. Deliver it before starting the next one.`,
    { iterationNumber },
  );

/**
 * A start that names items to carry over. Nothing is carried any more: every
 * item was passed before the Iteration was delivered, and the next one starts
 * empty (ITERATIONS_PLAN.md 6a). An empty list is still accepted.
 */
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
