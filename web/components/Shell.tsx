'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { EXAMPLE } from '../lib/contracts';
const PAGES = [['Home', '/'], ['Agreement', `/agreement/${EXAMPLE}`], ['Check', `/check/${EXAMPLE}`], ['What this does not prove', '/limits']] as const;
export function Header() {
  const path = usePathname();
  return <><a className="skip" href="#main">Skip to the page</a><header><div className="notice"><b>Test network.</b> Nothing here has real value.</div>
    <div className="wrap"><div className="top"><Link className="brand" href="/" aria-label="IndexClause, home">Index<span>Clause</span></Link>
      <nav aria-label="Main">{PAGES.map(([t, h]) => <Link key={h} href={h} aria-current={h === '/' ? (path === '/' ? 'page' : undefined) : path.startsWith(h.replace(/\/\d+$/, '')) ? 'page' : undefined}>{t}</Link>)}</nav></div></div></header></>;
}
