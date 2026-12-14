import { monitorEventLoopDelay } from 'node:perf_hooks';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { Worker } from 'node:worker_threads';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';

const scryptAsync = promisify(crypto.scrypt);

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

async function benchAsyncScrypt() {
  const salt = 'benchmark_salt_0123456789';
  const target = (await scryptAsync('BenchPass123!', salt, 64)).toString('hex');
  const h = monitorEventLoopDelay({ resolution: 5 });
  h.enable();

  const concurrency = 16;
  const start = performance.now();
  const latencies = await Promise.all(
    Array.from({ length: concurrency }, async () => {
      const t0 = performance.now();
      const derived = (await scryptAsync('BenchPass123!', salt, 64)).toString('hex');
      if (derived !== target) throw new Error('scrypt mismatch');
      return performance.now() - t0;
    })
  );
  const totalMs = performance.now() - start;
  h.disable();

  return {
    concurrency,
    totalMs: Number(totalMs.toFixed(2)),
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    eventLoopP95DelayMs: Number((h.percentile(95) / 1e6).toFixed(2)),
    eventLoopMaxDelayMs: Number((h.max / 1e6).toFixed(2)),
  };
}

async function benchWorkerSqlite() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatech-bench-'));
  const dbPath = path.join(tmpDir, 'bench.sqlite');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
  db.exec('CREATE TABLE items (id INTEGER PRIMARY KEY, cat TEXT, price INTEGER);');
  const ins = db.prepare('INSERT INTO items (cat, price) VALUES (?, ?)');
  db.exec('BEGIN;');
  for (let i = 0; i < 5000; i += 1) {
    ins.run(i % 2 === 0 ? 'laptop' : 'mobile', 10_000_000 + i * 1000);
  }
  db.exec('COMMIT;');
  db.close();

  const workerPath = path.resolve(process.cwd(), 'server/db/sqlite-worker.mjs');
  const worker = new Worker(workerPath);
  let nextId = 1;
  const pending = new Map();
  worker.on('message', (msg) => {
    const entry = pending.get(msg.id);
    if (!entry) return;
    pending.delete(msg.id);
    if (msg.ok) entry.resolve(msg.result);
    else entry.reject(new Error(msg.error));
  });

  const runBatch = () =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      worker.postMessage({
        id,
        dbPath,
        op: 'batch',
        queries: [
          {
            key: 'count',
            sql: 'SELECT COUNT(*) AS cnt, AVG(price) AS avg_p FROM items WHERE cat = ?',
            params: ['laptop'],
            mode: 'get',
          },
          {
            key: 'top',
            sql: 'SELECT id, price FROM items WHERE cat = ? ORDER BY price DESC LIMIT 12',
            params: ['laptop'],
            mode: 'all',
          },
        ],
      });
    });

  const h = monitorEventLoopDelay({ resolution: 5 });
  h.enable();
  const concurrency = 24;
  const start = performance.now();
  const latencies = await Promise.all(
    Array.from({ length: concurrency }, async () => {
      const t0 = performance.now();
      await runBatch();
      return performance.now() - t0;
    })
  );
  const totalMs = performance.now() - start;
  h.disable();

  await worker.terminate();
  fs.rmSync(tmpDir, { recursive: true, force: true });

  return {
    concurrency,
    totalMs: Number(totalMs.toFixed(2)),
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    eventLoopP95DelayMs: Number((h.percentile(95) / 1e6).toFixed(2)),
  };
}

async function benchHttpEndpoints(baseUrl) {
  const targets = [
    `${baseUrl}/api/health`,
    `${baseUrl}/api/products?category=mobile&oses=iOS%2018`,
    `${baseUrl}/api/products/suggest?q=MacBook`,
  ];
  const results = {};

  for (const url of targets) {
    const latencies = [];
    let okCount = 0;
    const tStart = performance.now();
    await Promise.all(
      Array.from({ length: 20 }, async () => {
        const t0 = performance.now();
        const res = await fetch(url);
        await res.arrayBuffer();
        if (res.ok) okCount += 1;
        latencies.push(performance.now() - t0);
      })
    );
    results[url] = {
      requests: 20,
      okCount,
      totalMs: Number((performance.now() - tStart).toFixed(2)),
      p50Ms: percentile(latencies, 50),
      p95Ms: percentile(latencies, 95),
    };
  }
  return results;
}

async function main() {
  const report = {
    asyncScrypt: await benchAsyncScrypt(),
    workerSqlite: await benchWorkerSqlite(),
  };

  if (process.argv.includes('--http')) {
    const baseUrl = process.env.BENCH_BASE_URL || 'http://127.0.0.1:3000';
    report.http = await benchHttpEndpoints(baseUrl);
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
