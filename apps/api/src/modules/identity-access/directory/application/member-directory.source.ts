import type {
  DirectoryCaller,
  DirectoryDescription,
  DirectoryRead,
} from '../domain/directory.types';

export abstract class MemberDirectorySource {
  abstract describe(): DirectoryDescription;

  abstract read(caller: DirectoryCaller): Promise<DirectoryRead>;
}
