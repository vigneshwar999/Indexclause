import type { NextConfig } from 'next';
const dev = process.env.NODE_ENV !== 'production';
// The browser may talk only to this site and to the three public nodes. An amount has nowhere else to go.
const nodes = 'https://bsc-testnet-rpc.publicnode.com https://data-seed-prebsc-1-s1.bnbchain.org:8545 https://data-seed-prebsc-2-s1.bnbchain.org:8545';
const csp = [`default-src 'self'`, `connect-src 'self' ${nodes}${dev ? ' ws:' : ''}`, `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ''}`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' data:`, `font-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`, `frame-ancestors 'none'`].join('; ');
export default {
  poweredByHeader: false,
  headers: async () => [{ source: '/:path*', headers: [{ key: 'Content-Security-Policy', value: csp }, { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' }] }],
} satisfies NextConfig;
