import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const srcImgDir = path.resolve(process.cwd(), 'src', 'assets', 'images');
const pubImgDir = path.resolve(process.cwd(), 'public', 'assets', 'images');
if (fs.existsSync(srcImgDir)) {
  fs.mkdirSync(pubImgDir, { recursive: true });
  for (const file of fs.readdirSync(srcImgDir)) {
    const srcFile = path.join(srcImgDir, file);
    const dstFile = path.join(pubImgDir, file);
    if (fs.statSync(srcFile).isFile() && !fs.existsSync(dstFile)) {
      fs.copyFileSync(srcFile, dstFile);
    }
  }
}

const args = process.argv.slice(2);
let port = process.env.PORT || '3000';
let host = process.env.HOST || '0.0.0.0';
const passThrough = [];

for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === '--port' || arg === '-p') {
    if (args[i + 1]) {
      port = args[i + 1];
      i += 1;
    }
  } else if (arg.startsWith('--port=')) {
    port = arg.slice('--port='.length) || port;
  } else if (arg === '--host' || arg === '-H' || arg === '--hostname') {
    if (args[i + 1] && !args[i + 1].startsWith('-')) {
      host = args[i + 1];
      i += 1;
    }
  } else if (arg.startsWith('--host=')) {
    host = arg.slice('--host='.length) || host;
  } else if (arg.startsWith('--hostname=')) {
    host = arg.slice('--hostname='.length) || host;
  } else if (arg === '--') {
    continue;
  } else {
    passThrough.push(arg);
  }
}

const nextBin = path.resolve(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
const child = spawn(
  process.execPath,
  [nextBin, 'dev', '-p', port, '-H', host, ...passThrough],
  { stdio: 'inherit', env: process.env }
);

const forwardSignal = (signal) => {
  if (!child.killed) {
    child.kill(signal);
  }
};

process.on('SIGINT', () => forwardSignal('SIGINT'));
process.on('SIGTERM', () => forwardSignal('SIGTERM'));

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
