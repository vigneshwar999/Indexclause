import '@fontsource-variable/public-sans/index.css';
import '@fontsource-variable/spline-sans-mono/index.css';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Header } from '../components/Shell';

export const metadata: Metadata = {
  title: { default: 'IndexClause: the raise is provable, the amount is private', template: '%s | IndexClause' },
  description: 'Two people agree that a rent or salary follows official inflation. Anyone can check the raise. The amount stays encrypted.',
};
export const viewport: Viewport = { themeColor: '#12181a' };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><Header /><div className="wrap">{children}
    <footer><p>Not affiliated with Primus Labs or the US Bureau of Labor Statistics. BLS.gov cannot vouch for the data or analyses derived from these data after the data have been retrieved from BLS.gov.</p>
      <p>A test project. Not audited, and not legal advice. Some places limit rent increases by law.</p></footer></div></body></html>;
}
