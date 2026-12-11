'use client';
import { useEffect, useRef, useState } from 'react';
import { listHosts } from '../data/hosts-api';
import { listCertificates } from '../data/certificates-api';
import {
  assignHost,
  getAssignment,
  getAssignmentDefaults,
  getReadiness,
  unassignHost,
} from '../data/assignments-api';
import {
  fallbackAssignmentDefaults,
  healthyHosts,
  requestedConfig,
  type AssignmentRequestConfig,
  type HostAssignment,
  type MachineSummary,
  type ReadinessCheck,
} from '../model/host-types';
import {
  bindingProblem,
  tlsFromChoice,
  withBindingField,
  withIngressMode,
  type AddressBinding,
  type Certificate,
  type IngressMode,
} from '../model/address-binding';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';
export interface HostAssignmentOptions {
  projectId: string;
  environmentId: string;
  workspaceId: string;
  slots: ReadonlyArray<'frontend' | 'backend'>;
  production: boolean;
  canManage: boolean;
}
export function useHostAssignmentViewModel(options: HostAssignmentOptions) {
  const { projectId, environmentId, workspaceId, production, canManage } =
    options;
  const [hosts, setHosts] = useState<MachineSummary[]>([]),
    [current, setCurrent] = useState<HostAssignment | null>(null);
  const [checks, setChecks] = useState<ReadinessCheck[]>([]),
    [error, setError] = useState<string | null>(null);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
      'loading',
    ),
    [busy, setBusy] = useState(false),
    [reload, setReload] = useState(0);
  const [selected, setSelected] = useState(''),
    [confirmation, setConfirmation] = useState<'replace' | 'unassign' | null>(
      null,
    );
  const [config, setConfig] = useState<AssignmentRequestConfig>(() => ({
    ...fallbackAssignmentDefaults(options.slots),
    ingress: { mode: production ? 'tunnel' : 'direct', publicUrl: null },
  }));
  const pending = useRef(false),
    active = useRef(true),
    request = useRef<{ key: string; id: string } | null>(null);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const tunnelWatch = useRef({ projectId, environmentId, tunnel: false });
  const serverReads = useLatestRequestSequence();
  const confirmedFor = useRef<string | null>(null);
  const rememberedBinding = useRef<AddressBinding | undefined>(undefined);
  useEffect(() => {
    tunnelWatch.current = {
      projectId,
      environmentId,
      tunnel:
        current?.config?.ingress.mode === 'tunnel' ||
        current?.config?.ingress.mode === 'bound',
    };
  }, [projectId, environmentId, current]);
  useEffect(() => {
    let relevant = true;
    Promise.all([
      listHosts(workspaceId),
      getAssignment(projectId, environmentId),
      getReadiness(projectId, environmentId),
      getAssignmentDefaults(projectId, environmentId).catch(() => null),
      listCertificates(workspaceId).catch(() => [] as Certificate[]),
    ])
      .then(([machines, assignment, readiness, defaults, uploaded]) => {
        if (!relevant) return;
        serverReads.invalidate();
        setHosts(
          machines.filter(
            (host) =>
              host.status !== 'revoked' && host.status !== 'enrollment_pending',
          ),
        );
        setCurrent(assignment);
        setChecks(readiness.checks);
        setCertificates(uploaded);
        setStatus('ready');
        setError(null);
        if (assignment?.config) {
          setSelected(assignment.machineId);
          setConfig(requestedConfig(assignment.config));
        } else if (defaults) {
          setConfig((old) => ({
            ...old,
            ports: defaults.ports,
            health: defaults.health,
          }));
        }
      })
      .catch((cause: unknown) => {
        if (relevant) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'Unable to read host assignment.',
          );
          setStatus('error');
        }
      });
    return () => {
      relevant = false;
    };
  }, [workspaceId, projectId, environmentId, reload, serverReads]);
  useEffect(() => {
    const refreshTunnel = () => {
      const watched = tunnelWatch.current;
      if (!watched.tunnel) return;
      const lease = serverReads.begin();
      Promise.all([
        getAssignment(watched.projectId, watched.environmentId),
        getReadiness(watched.projectId, watched.environmentId),
      ])
        .then(([assignment, readiness]) => {
          if (!active.current || !lease.isCurrent()) return;
          setChecks(readiness.checks);
          setCurrent(assignment);
        })
        .catch(() => {});
    };
    const timer = setInterval(() => {
      listHosts(workspaceId)
        .then((machines) => {
          if (!active.current) return;
          setHosts(
            machines.filter(
              (host) =>
                host.status !== 'revoked' &&
                host.status !== 'enrollment_pending',
            ),
          );
        })
        .catch(() => {});
      refreshTunnel();
    }, 20_000);
    return () => clearInterval(timer);
  }, [workspaceId, serverReads]);
  const choices = healthyHosts(hosts);
  const automatic = choices.length === 1 ? choices[0]! : null;
  const machineId = selected || automatic?.id || '';
  const ingressProblem =
    config.ingress.mode === 'bound'
      ? bindingProblem(config.ingress.binding, { production, certificates })
      : null;
  function confirmed(kind: 'replace' | 'unassign'): boolean {
    if (confirmation !== kind) {
      confirmedFor.current = current?.id ?? null;
      setConfirmation(kind);
      return false;
    }
    if (confirmedFor.current === (current?.id ?? null)) return true;
    confirmedFor.current = null;
    setConfirmation(null);
    setError(
      'The assignment changed on the server since you confirmed. Review it, then confirm again.',
    );
    return false;
  }
  function requestIdFor(key: string): string {
    if (request.current?.key !== key)
      request.current = { key, id: crypto.randomUUID() };
    return request.current.id;
  }
  async function assign() {
    if (!canManage || pending.current || !machineId || ingressProblem) return;
    if ((current || confirmation === 'replace') && !confirmed('replace'))
      return;
    const requestId = requestIdFor(
      JSON.stringify({ machineId, current: current?.id, config }),
    );
    await perform(async () => {
      const result = await assignHost(projectId, environmentId, {
        ...(selected ? { machineId: selected } : {}),
        expectedAssignmentId: current?.id ?? null,
        requestId,
        config,
      });
      if (active.current) {
        serverReads.invalidate();
        setCurrent(result);
        setConfirmation(null);
        setReload((value) => value + 1);
      }
    });
  }
  async function unassign() {
    if (!canManage || !current || pending.current) return;
    if (!confirmed('unassign')) return;
    pending.current = true;
    setBusy(true);
    try {
      await unassignHost(projectId, environmentId, current.id);
      if (active.current) {
        serverReads.invalidate();
        setCurrent(null);
        setConfirmation(null);
        setReload((value) => value + 1);
      }
    } catch (cause) {
      if (active.current)
        setError(
          cause instanceof Error ? cause.message : 'Unassignment failed.',
        );
    } finally {
      pending.current = false;
      if (active.current) setBusy(false);
    }
  }
  async function perform(action: () => Promise<void>) {
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      if (active.current)
        setError(
          cause instanceof Error
            ? cause.message
            : 'Assignment failed. Reload after a conflict, or retry after a network error.',
        );
    } finally {
      pending.current = false;
      if (active.current) setBusy(false);
    }
  }
  function port(slot: 'frontend' | 'backend', value: string) {
    setConfig((old) => ({
      ...old,
      ports: old.ports.map((item) =>
        item.slot === slot ? { ...item, containerPort: Number(value) } : item,
      ),
    }));
    setConfirmation(null);
  }
  function health(slot: 'frontend' | 'backend', value: string) {
    setConfig((old) => ({
      ...old,
      health: old.health.map((item) =>
        item.slot === slot ? { ...item, path: value || null } : item,
      ),
    }));
    setConfirmation(null);
  }
  function edit(
    change: (old: AssignmentRequestConfig) => AssignmentRequestConfig,
  ) {
    setConfig(change);
    setConfirmation(null);
  }
  function setIngressMode(mode: IngressMode) {
    edit((old) => {
      if (old.ingress.mode === 'bound')
        rememberedBinding.current = old.ingress.binding;
      return {
        ...old,
        ingress: withIngressMode(old.ingress, mode, rememberedBinding.current),
      };
    });
  }
  function editBinding(change: (old: AddressBinding) => AddressBinding) {
    edit((old) =>
      old.ingress.mode === 'bound'
        ? {
            ...old,
            ingress: { ...old.ingress, binding: change(old.ingress.binding) },
          }
        : old,
    );
  }
  return {
    hosts,
    choices,
    automatic,
    canAssign: Boolean(machineId),
    current,
    checks,
    error,
    status,
    busy,
    selected,
    setSelected: (value: string) => {
      setSelected(value);
      setConfirmation(null);
    },
    config,
    setConfig: (value: Parameters<typeof setConfig>[0]) => {
      setConfig(value);
      setConfirmation(null);
    },
    production,
    certificates,
    ingressProblem,
    setIngressMode,
    setBindingField: (field: 'hostname' | 'listenAddress', value: string) =>
      editBinding((old) => withBindingField(old, field, value)),
    setBindingTls: (choice: string) =>
      editBinding((old) => ({ ...old, tls: tlsFromChoice(choice) })),
    confirmation,
    cancel: () => setConfirmation(null),
    assign,
    unassign,
    port,
    health,
    reload: () => setReload((value) => value + 1),
  };
}
