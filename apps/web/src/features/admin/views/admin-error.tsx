import type { ReactNode } from 'react';

export function AdminError({
  message,
  children,
}: Readonly<{ message: string; children: ReactNode }>) {
  return (
    <div className="error-inline" role="alert">
      <span className="error-inline-icon" aria-hidden="true">
        !
      </span>
      <p className="error-inline-msg">{message}</p>
      {children}
    </div>
  );
}
