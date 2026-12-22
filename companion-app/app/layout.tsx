import type { Metadata } from 'next';
import { Nunito } from 'next/font/google';
import './globals.css';

const nunito = Nunito({
  variable: '--font-nunito',
  subsets: ['latin'],
  weight: ['400', '600', '700', '800', '900'],
});

export const metadata: Metadata = {
  title: 'Race to Midnight',
  description: 'NYE party board game companion',
};

type LayoutProps<T extends string> = { children: React.ReactNode; params?: Promise<Record<T, string>> };

export default function RootLayout({ children }: LayoutProps<string>) {
  return (
    <html lang="en" className={`${nunito.variable} h-full`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
