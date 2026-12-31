'use client';

import { encode } from 'uqr';

export function PageQrCode({
  url,
  label,
}: Readonly<{ url: string; label: string }>) {
  const { data, size } = encode(url, { border: 2 });
  const path = data
    .flatMap((row, y) =>
      row.flatMap((dark, x) =>
        dark ? [`M${String(x)} ${String(y)}h1v1h-1z`] : [],
      ),
    )
    .join('');
  return (
    <svg
      className="qa-apps__qr-code"
      viewBox={`0 0 ${String(size)} ${String(size)}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
