// Runs the pinned Foundry build that npm installed, on Windows, Linux or macOS.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = `forge-${process.platform}-${process.arch === 'arm64' ? 'arm64' : 'amd64'}`;
const bin = path.join(root, 'node_modules', '@foundry-rs', pkg, 'bin', process.platform === 'win32' ? 'forge.exe' : 'forge');
const [profile, ...args] = process.argv[2] === '--fork' ? ['fork', ...process.argv.slice(3)] : ['default', ...process.argv.slice(2)];
const r = spawnSync(bin, args, { cwd: root, stdio: 'inherit', env: { ...process.env, FOUNDRY_PROFILE: profile } });
if (r.error) console.error('Foundry is not installed. Run: npm ci --ignore-scripts', r.error.message);
process.exit(r.status ?? 1);
