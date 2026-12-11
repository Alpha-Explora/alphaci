import { CAPABILITIES } from './capability-registry.js';
import type {
  CapabilityOptionRecord,
  CapabilityRecord,
} from './capability-record.types.js';
import type { CapabilityKey } from './capability-types.js';

type RegistryRecord = (typeof CAPABILITIES)[number];

type OptionsOf<K extends CapabilityKey> =
  Extract<RegistryRecord, { readonly key: K }> extends {
    readonly options: readonly (infer Option)[];
  }
    ? Option
    : never;

export type CapabilityOptionKey<K extends CapabilityKey> =
  OptionsOf<K> extends { readonly key: infer Key extends string } ? Key : never;

export type CapabilityOptionValue<
  K extends CapabilityKey,
  N extends CapabilityOptionKey<K>,
> =
  Extract<OptionsOf<K>, { readonly key: N }> extends {
    readonly values: readonly (infer Value extends string)[];
  }
    ? Value
    : never;

export type CapabilityOptionValues = Readonly<
  Partial<Record<CapabilityKey, Readonly<Record<string, string>>>>
>;

type EnvLike = Readonly<Record<string, string | undefined>>;

export function parseCapabilityOptions(
  env: EnvLike,
  registry: readonly CapabilityRecord[] = CAPABILITIES,
): CapabilityOptionValues {
  const resolved: Partial<Record<string, Readonly<Record<string, string>>>> =
    {};
  for (const record of registry) {
    if (record.options === undefined || record.options.length === 0) continue;
    resolved[record.key] = Object.fromEntries(
      record.options.map((option) => [option.key, readOption(env, option)]),
    );
  }
  return resolved;
}

function readOption(env: EnvLike, option: CapabilityOptionRecord): string {
  const raw = (env[option.env] ?? '').trim().toLowerCase();
  if (raw === '') return option.default;
  if (!option.values.includes(raw)) {
    throw new Error(
      `[config] Invalid ${option.env}: '${raw}'. ` +
        `Allowed values: ${option.values.join(', ')}. ` +
        `Default when unset: ${option.default}.`,
    );
  }
  return raw;
}
