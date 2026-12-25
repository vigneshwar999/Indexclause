import next from 'eslint-config-next/core-web-vitals';
import ts from 'eslint-config-next/typescript';
const config = [...next, ...ts, {
  ignores: ['.next/**', 'public/**', 'next-env.d.ts'],
}, {
  // These pages read the chain and the wallet when they open, which has to set state from an effect.
  rules: { 'react-hooks/set-state-in-effect': 'off' },
}];
export default config;
