import {
  addInstance,
  checkInstance,
  getInstances,
  removeInstance,
  updateInstance,
} from '@/features/admin/data/admin-api';

import type { Instance } from '../model/admin-types';

export interface InstanceInput {
  name: string;
  url: string;
}

export const instancesRepository = {
  async list(): Promise<Instance[]> {
    return (await getInstances()).items;
  },

  add(input: InstanceInput): Promise<Instance> {
    return addInstance(input);
  },

  update(id: string, input: InstanceInput): Promise<Instance> {
    return updateInstance(id, input);
  },

  check(id: string): Promise<Instance> {
    return checkInstance(id);
  },

  remove(id: string): Promise<void> {
    return removeInstance(id);
  },
};
