import type {
  Instance,
  InstancesResponse,
  SaveInstanceRequest,
} from '@alphaci/api-contracts';

export const INSTANCES_PORT = Symbol('INSTANCES_PORT');

export interface InstancesPort {
  list(): Promise<InstancesResponse>;
  add(actorId: string, input: SaveInstanceRequest): Promise<Instance>;
  update(
    actorId: string,
    id: string,
    input: SaveInstanceRequest,
  ): Promise<Instance>;
  check(id: string): Promise<Instance>;
  remove(actorId: string, id: string): Promise<void>;
}
