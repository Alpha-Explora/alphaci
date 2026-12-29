'use client';

import { useNameOf } from '../view-models/use-name-of';

export function PersonName({
  login,
  withUsername = false,
}: Readonly<{ login: string; withUsername?: boolean }>) {
  const name = useNameOf()(login);
  if (!withUsername || name === login) return name;
  return (
    <>
      {name} <span className="person-username">@{login}</span>
    </>
  );
}
