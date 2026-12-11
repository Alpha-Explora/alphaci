export interface RecordedCall {
  port: string;
  method: string;
  args: unknown[];
}

const NOT_A_PORT_METHOD = new Set([
  'then',
  'constructor',
  'toJSON',
  'onModuleInit',
  'onApplicationBootstrap',
  'onModuleDestroy',
  'beforeApplicationShutdown',
  'onApplicationShutdown',
]);

type Member = (...args: unknown[]) => unknown;

export interface RecordingPortBehaviour {
  silent?: Record<string, Member>;
  answers?: Record<string, Member>;
}

export function recordingPort(
  port: string,
  calls: RecordedCall[],
  { silent = {}, answers = {} }: RecordingPortBehaviour = {},
): object {
  const has = (members: Record<string, Member>, name: string) =>
    Object.prototype.hasOwnProperty.call(members, name);
  return new Proxy(
    {},
    {
      get(_target, property) {
        if (typeof property === 'symbol' || NOT_A_PORT_METHOD.has(property)) {
          return undefined;
        }
        if (has(silent, property)) return silent[property];
        return (...args: unknown[]) => {
          calls.push({ port, method: property, args });
          if (has(answers, property)) return answers[property]!(...args);
          return Promise.reject(
            new Error(
              'E2E: unexpected external call ' + port + '.' + property + '.',
            ),
          );
        };
      },
    },
  );
}
