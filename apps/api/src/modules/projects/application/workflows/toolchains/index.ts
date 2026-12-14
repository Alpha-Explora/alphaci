import { ToolchainFragmentRegistry } from '#kernel/ports/toolchain-fragment.port';

import { dotnetToolchainFragment } from './dotnet-toolchain.fragment';
import { nodeToolchainFragments } from './node-toolchain.fragment';

export { dotnetToolchainFragment } from './dotnet-toolchain.fragment';
export { nodeToolchainFragments } from './node-toolchain.fragment';

export const defaultToolchainRegistry = new ToolchainFragmentRegistry([
  ...nodeToolchainFragments,
  dotnetToolchainFragment,
]);
