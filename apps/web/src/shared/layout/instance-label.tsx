export function instanceLabel(): string | null {
  return process.env.NEXT_PUBLIC_ALPHACI_INSTANCE_LABEL?.trim() || null;
}

export function InstanceLabel() {
  const label = instanceLabel();
  return label ? <span className="instance-label">{label}</span> : null;
}
