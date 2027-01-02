export type InstanceState =
  'unchecked' | 'working' | 'problem' | 'not_answering';

export type InstanceOutageState = Extract<
  InstanceState,
  'problem' | 'not_answering'
>;

export interface InstanceOutage {
  state: InstanceOutageState;
  startedAt: string;
  endedAt: string | null;
}

export interface Instance {
  id: string;
  name: string;
  url: string;
  state: InstanceState;
  checkedAt: string | null;
  answeredAt: string | null;
  runningSince: string | null;
  version: string | null;
  upPercent: number | null;
  outages: InstanceOutage[];
  addedAt: string;
}

export interface InstancesResponse {
  items: Instance[];
}

export interface SaveInstanceRequest {
  name: string;
  url: string;
}
