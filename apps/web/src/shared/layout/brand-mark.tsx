import { useId } from 'react';

type BrandMarkTone = 'auto' | 'on-dark';

interface BrandMarkProps {
  variant?: 'icon' | 'lockup';
  tone?: BrandMarkTone;
  height: number;
  decorative?: boolean;
  className?: string;
}

const COLORS: Record<BrandMarkTone, { ink: string; accent: string }> = {
  auto: { ink: 'var(--logo-ink)', accent: 'var(--logo-accent)' },
  'on-dark': { ink: '#fbfbfb', accent: 'var(--terracotta-500)' },
};

const ACCENT_RING =
  'M 381.59 112.83 A 108.00 98.99 -49.06 1 0 240.05 275.99 A 108.00 98.99 -49.06 1 0 381.59 112.83 Z M 360.54 119.80 A 92.22 82.76 -54.58 1 0 253.64 270.10 A 92.22 82.76 -54.58 1 0 360.54 119.80 Z';
const INK_RING =
  'M 266.34 300.90 A 95.86 89.35 -10.17 1 0 77.64 334.76 A 95.86 89.35 -10.17 1 0 266.34 300.90 Z M 250.92 312.36 A 78.83 73.82 -3.63 1 0 93.58 322.34 A 78.83 73.82 -3.63 1 0 250.92 312.36 Z';
const WORD_ALPHA =
  'M448.9 236H423.8L413.8 210H368L358.5 236H334L378.6 121.5H403.1ZM406.3 190.7 390.6 148.2 375.1 190.7ZM457 236V121.5H479V236ZM496.9 153H517.3V165.2Q521.3 159 528.1 155.1Q534.9 151.2 543.2 151.2Q557.6 151.2 567.7 162.5Q577.8 173.8 577.8 194Q577.8 214.8 567.6 226.4Q557.5 237.9 543 237.9Q536.2 237.9 530.6 235.1Q525 232.4 518.8 225.8V267.6H496.9ZM518.6 193.1Q518.6 207.1 524.1 213.8Q529.7 220.5 537.6 220.5Q545.3 220.5 550.4 214.3Q555.5 208.2 555.5 194.2Q555.5 181.2 550.2 174.8Q545 168.5 537.2 168.5Q529.2 168.5 523.9 174.7Q518.6 180.9 518.6 193.1ZM613.1 121.5V163.6Q623.7 151.2 638.5 151.2Q646.1 151.2 652.2 154Q658.2 156.8 661.3 161.2Q664.4 165.5 665.6 170.8Q666.7 176.2 666.7 187.3V236H644.7V192.2Q644.7 179.1 643.5 175.6Q642.2 172.1 639.1 170Q635.9 168 631.1 168Q625.7 168 621.4 170.6Q617.1 173.3 615.1 178.6Q613.1 184 613.1 194.4V236H591.1V121.5ZM701.4 178.3 681.4 174.8Q684.8 162.7 693 156.9Q701.2 151.2 717.4 151.2Q732.1 151.2 739.2 154.6Q746.4 158.1 749.4 163.5Q752.3 168.8 752.3 183.1L752.1 208.7Q752.1 219.7 753.1 224.9Q754.2 230.1 757.1 236H735.3Q734.5 233.8 733.2 229.5Q732.7 227.6 732.5 226.9Q726.8 232.4 720.4 235.1Q714 237.9 706.8 237.9Q693.9 237.9 686.6 230.9Q679.2 224 679.2 213.3Q679.2 206.3 682.5 200.8Q685.9 195.3 691.9 192.4Q698 189.4 709.4 187.2Q724.8 184.4 730.7 181.9V179.7Q730.7 173.3 727.6 170.6Q724.5 168 715.8 168Q710 168 706.7 170.3Q703.4 172.6 701.4 178.3ZM730.7 196.2Q726.5 197.6 717.4 199.5Q708.2 201.5 705.4 203.3Q701.1 206.4 701.1 211.1Q701.1 215.7 704.6 219Q708 222.4 713.3 222.4Q719.2 222.4 724.6 218.5Q728.6 215.5 729.9 211.2Q730.7 208.4 730.7 200.5Z';
const WORD_CI =
  'M843.4 193.9 865.8 201Q860.6 219.8 848.6 228.9Q836.7 238 818.2 238Q795.4 238 780.7 222.4Q766 206.8 766 179.8Q766 151.2 780.8 135.3Q795.6 119.5 819.6 119.5Q840.6 119.5 853.8 131.9Q861.6 139.3 865.5 153L842.6 158.5Q840.6 149.6 834.1 144.4Q827.7 139.3 818.5 139.3Q805.7 139.3 797.8 148.4Q789.9 157.6 789.9 178Q789.9 199.8 797.7 209Q805.5 218.2 818 218.2Q827.2 218.2 833.8 212.3Q840.5 206.5 843.4 193.9ZM880.9 236V121.5H904.1V236Z';

const VIEW_BOX = {
  icon: { x: 72, y: 84, width: 346, height: 328 },
  lockup: { x: 48, y: 52, width: 866, height: 256 },
} as const;

function Symbol({
  id,
  ink,
  accent,
}: Readonly<{ id: string; ink: string; accent: string }>) {
  return (
    <>
      <defs>
        <mask id={`${id}-middle`}>
          <rect width="500" height="500" fill="white" />
          <rect x="181.5" y="195.5" width="114" height="114" rx="23" />
        </mask>
        <mask id={`${id}-check`}>
          <rect width="500" height="500" fill="white" />
          <rect x="252" y="122" width="121" height="118" rx="23" />
        </mask>
        <mask id={`${id}-ring`}>
          <rect width="500" height="500" fill="white" />
          <rect x="181.5" y="195.5" width="114" height="114" rx="23" />
          <rect x="252" y="122" width="121" height="118" rx="23" />
        </mask>
      </defs>
      <path
        d={ACCENT_RING}
        fill={accent}
        fillRule="evenodd"
        mask={`url(#${id}-ring)`}
      />
      <path
        d={INK_RING}
        fill={ink}
        fillRule="evenodd"
        mask={`url(#${id}-middle)`}
      />
      <rect
        x="121"
        y="270"
        width="100"
        height="99"
        rx="18"
        fill={ink}
        mask={`url(#${id}-middle)`}
      />
      <rect
        x="189"
        y="203"
        width="99"
        height="99"
        rx="18"
        fill={ink}
        mask={`url(#${id}-check)`}
      />
      <rect x="260" y="130" width="105" height="102" rx="18" fill={accent} />
      <path
        d="M 288 178 L 303.5 194.5 L 340 160"
        fill="none"
        stroke="#fff"
        strokeWidth="16.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}

export function BrandRings({ className }: Readonly<{ className?: string }>) {
  return (
    <svg
      viewBox="60 70 370 350"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d={ACCENT_RING} fill="currentColor" fillRule="evenodd" />
      <path d={INK_RING} fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}

export function BrandMark({
  variant = 'lockup',
  tone = 'auto',
  height,
  decorative = false,
  className,
}: Readonly<BrandMarkProps>) {
  const id = useId();
  const { ink, accent } = COLORS[tone];
  const box = VIEW_BOX[variant];
  const accessibility = decorative
    ? { 'aria-hidden': true }
    : { role: 'img', 'aria-label': 'AlphaCI' };

  return (
    <svg
      viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
      width={Math.round((height * box.width) / box.height)}
      height={height}
      className={className}
      focusable="false"
      {...accessibility}
    >
      {variant === 'icon' ? (
        <Symbol id={id} ink={ink} accent={accent} />
      ) : (
        <>
          <g transform="translate(-8 -14) scale(0.78)">
            <Symbol id={id} ink={ink} accent={accent} />
          </g>
          <path d={WORD_ALPHA} fill={ink} />
          <path d={WORD_CI} fill={accent} />
        </>
      )}
    </svg>
  );
}
