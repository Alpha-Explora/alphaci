import type { DeploymentProvidersResponse } from '@alphaci/api-contracts';
import { z } from 'zod';

type Matches<Schema extends z.ZodType, Contract> =
  z.output<Schema> extends Contract
    ? Contract extends z.output<Schema>
      ? true
      : never
    : never;

const CapabilitiesSchema = z.strictObject({
  envVars: z.boolean(),
  logs: z.boolean(),
  deployHistory: z.boolean(),
  teardown: z.boolean(),
  managedMode: z.boolean(),
  liveStatus: z.boolean(),
  connectivity: z.enum(['direct', 'indirect']),
  enumerable: z.boolean(),
  credentialCustody: z.enum(['platform', 'external']),
  envProvisioning: z.boolean().exactOptional(),
  previewDeployments: z.boolean().exactOptional(),
  logFilters: z
    .array(z.enum(['level', 'type', 'text', 'instance']))
    .readonly()
    .exactOptional(),
});

const FormSchema = z.strictObject({
  fields: z.array(
    z.strictObject({
      key: z.string(),
      label: z.string(),
      required: z.boolean(),
    }),
  ),
});

const summary = {
  id: z.string().min(1),
  label: z.string().min(1),
  supportedSlots: z.array(z.string()),
  capabilities: CapabilitiesSchema,
  configSchema: FormSchema,
  credentialSchema: FormSchema,
};

export const DeploymentProvidersResponseSchema = z.strictObject({
  providers: z.array(
    z.union([
      z.strictObject({ ...summary, enabled: z.literal(true) }),
      z.strictObject({
        ...summary,
        enabled: z.literal(false),
        reason: z.string().min(1),
      }),
    ]),
  ),
});

export const _deploymentProviders: Matches<
  typeof DeploymentProvidersResponseSchema,
  DeploymentProvidersResponse
> = true;
