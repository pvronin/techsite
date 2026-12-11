import { rmSync } from 'node:fs';

for (const target of ['dist', 'coverage', 'server.js']) {
  rmSync(target, { recursive: true, force: true });
}
