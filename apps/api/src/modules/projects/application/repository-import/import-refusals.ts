import type {
  ImportedRepository,
  ImportRefusalCode,
} from '@alphaci/api-contracts';

const REFUSAL_MESSAGES: Readonly<Record<ImportRefusalCode, string>> = {
  REPOSITORY_ALREADY_ADDED: 'This repository is already in AlphaCI.',
  REPOSITORY_NOT_ACCESSIBLE: 'Your GitHub account cannot open this repository.',
  REPOSITORY_NOT_ADDED: 'This repository could not be added. Try it again.',
};

export function refusedRepository(
  repoFullName: string,
  code: ImportRefusalCode,
): ImportedRepository {
  return {
    repoFullName,
    projectId: null,
    code,
    error: REFUSAL_MESSAGES[code],
  };
}
