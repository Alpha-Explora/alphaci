import type { ReactNode } from 'react';

export function WizardCard({
  children,
  title,
}: Readonly<{ children: ReactNode; title: string }>) {
  return (
    <section className="wizard-card" aria-label={title}>
      <h3 className="wizard-card__title">{title}</h3>
      {children}
    </section>
  );
}
