import { PersonName } from '@/features/people/names';

export function ReportPerson({
  actor,
}: Readonly<{ actor: { login: string | null } | null | undefined }>) {
  return actor?.login ? (
    <PersonName login={actor.login} withUsername />
  ) : (
    'Unknown'
  );
}
