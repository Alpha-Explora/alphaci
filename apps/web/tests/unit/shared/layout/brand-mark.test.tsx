import { renderToStaticMarkup } from 'react-dom/server';

import { BrandMark } from '../../../../src/shared/layout/brand-mark';
import { InstanceLabel } from '../../../../src/shared/layout/instance-label';

describe('BrandMark', () => {
  it('is an image named AlphaCI', () => {
    const html = renderToStaticMarkup(<BrandMark height={32} />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="AlphaCI"');
  });

  it('is hidden from assistive technology when decorative', () => {
    const html = renderToStaticMarkup(
      <BrandMark variant="icon" height={14} decorative />,
    );
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('aria-label');
  });

  it('follows the theme unless it sits on a dark surface', () => {
    expect(renderToStaticMarkup(<BrandMark height={32} />)).toContain(
      'var(--logo-ink)',
    );
    expect(
      renderToStaticMarkup(<BrandMark height={32} tone="on-dark" />),
    ).not.toContain('var(--logo-ink)');
  });

  it('gives two marks on one page their own mask ids', () => {
    const html = renderToStaticMarkup(
      <>
        <BrandMark height={32} />
        <BrandMark height={32} />
      </>,
    );
    const ids = [...html.matchAll(/<mask id="([^"]+)"/g)].map(
      (match) => match[1],
    );
    expect(ids).toHaveLength(6);
    expect(new Set(ids).size).toBe(6);
  });
});

describe('InstanceLabel', () => {
  const original = process.env.NEXT_PUBLIC_ALPHACI_INSTANCE_LABEL;

  afterEach(() => {
    if (original === undefined)
      delete process.env.NEXT_PUBLIC_ALPHACI_INSTANCE_LABEL;
    else process.env.NEXT_PUBLIC_ALPHACI_INSTANCE_LABEL = original;
  });

  it('shows the configured label', () => {
    process.env.NEXT_PUBLIC_ALPHACI_INSTANCE_LABEL = 'AlphaCI Internal';
    expect(renderToStaticMarkup(<InstanceLabel />)).toContain(
      'AlphaCI Internal',
    );
  });

  it('shows nothing when no label is set', () => {
    delete process.env.NEXT_PUBLIC_ALPHACI_INSTANCE_LABEL;
    expect(renderToStaticMarkup(<InstanceLabel />)).toBe('');
  });
});
