import type { Metadata, Viewport } from 'next';
import { Space_Grotesk, Plus_Jakarta_Sans, Outfit } from 'next/font/google';
import './globals.css';
import { instanceLabel } from '@/shared/layout/instance-label';
import { ThemeProvider } from '@/shared/layout/theme-context';
import { SIDEBAR_PIN_BOOT_SCRIPT } from '@/features/workspace/selection';

const displayFont = Space_Grotesk({
  variable: '--font-display',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
});

const bodyFont = Space_Grotesk({
  variable: '--font-body',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
});

const dashBodyFont = Plus_Jakarta_Sans({
  variable: '--font-dash-body',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
});

const dashDisplayFont = Outfit({
  variable: '--font-dash-display',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
});

const siteTitle = instanceLabel() ?? 'ALPHACI CI/CD Platform';

export const metadata: Metadata = {
  title: {
    default: siteTitle,
    template: `%s | ${siteTitle}`,
  },
  description:
    'Internal employee workspace for provisioning GitHub projects with governed CI/CD workflows, starter files, and managed Actions secrets.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SIDEBAR_PIN_BOOT_SCRIPT }} />
      </head>
      <body
        className={`${displayFont.variable} ${bodyFont.variable} ${dashBodyFont.variable} ${dashDisplayFont.variable} antialiased`}
        suppressHydrationWarning
      >
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
