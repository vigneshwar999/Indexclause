// Primus's decryption engine, copied from its pinned package so that the site serves it itself. Runs before dev and build.
import { copyFileSync, mkdirSync } from 'node:fs';
const from = new URL('../node_modules/@primuslabs/fhetransform-sdk/dist/native/kms/web/', import.meta.url), to = new URL('../public/primus/', import.meta.url);
mkdirSync(to, { recursive: true });
for (const f of ['kms_lib.js', 'kms_lib_bg.wasm']) copyFileSync(new URL(f, from), new URL(f, to));
