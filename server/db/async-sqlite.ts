import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import type { SQLInputValue } from 'node:sqlite';
import { ENV } from '../config/env';

type WorkerOp = 'get' | 'all' | 'run';

export interface AsyncBatchTask {
  op: WorkerOp;
  sql: string;
  params?: SQLInputValue[];
}

interface PendingJob {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
}

const globalForWorker = globalThis as typeof globalThis & {
  __avatechSqliteWorker?: Worker;
  __avatechSqlitePending?: Map<number, PendingJob>;
  __avatechSqliteSeq?: number;
};

function getPendingMap(): Map<number, PendingJob> {
  if (!globalForWorker.__avatechSqlitePending) {
    globalForWorker.__avatechSqlitePending = new Map();
  }
  return globalForWorker.__avatechSqlitePending;
}

function getWorker(): Worker {
  if (globalForWorker.__avatechSqliteWorker) {
    return globalForWorker.__avatechSqliteWorker;
  }

  const workerPath = path.resolve(process.cwd(), 'server/db/sqlite-worker.mjs');
  if (!fs.existsSync(workerPath)) {
    throw new Error(`SQLite worker script not found at ${workerPath}`);
  }

  const worker = new Worker(workerPath);
  worker.unref();

  worker.on('message', (msg: { id: number; ok: boolean; result?: unknown; error?: string }) => {
    const pending = getPendingMap();
    const job = pending.get(msg.id);
    if (!job) return;
    pending.delete(msg.id);
    if (msg.ok) {
      job.resolve(msg.result);
    } else {
      job.reject(new Error(msg.error || 'SQLite worker query failed'));
    }
  });

  worker.on('error', (err) => {
    const pending = getPendingMap();
    for (const [id, job] of pending.entries()) {
      pending.delete(id);
      job.reject(err instanceof Error ? err : new Error(String(err)));
    }
    globalForWorker.__avatechSqliteWorker = undefined;
  });

  worker.on('exit', () => {
    const pending = getPendingMap();
    for (const [id, job] of pending.entries()) {
      pending.delete(id);
      job.reject(new Error('SQLite worker exited unexpectedly'));
    }
    globalForWorker.__avatechSqliteWorker = undefined;
  });

  globalForWorker.__avatechSqliteWorker = worker;
  return worker;
}

function dispatchToWorker<T>(payload: Record<string, unknown>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const worker = getWorker();
    const nextId = (globalForWorker.__avatechSqliteSeq || 0) + 1;
    globalForWorker.__avatechSqliteSeq = nextId;
    getPendingMap().set(nextId, {
      resolve: resolve as (value: unknown) => void,
      reject,
    });
    worker.postMessage({ id: nextId, ...payload });
  });
}

export function asyncSqliteGet<T = Record<string, unknown>>(
  sql: string,
  params: SQLInputValue[] = [],
  dbPath = ENV.SQLITE_DB_PATH
): Promise<T | null> {
  return dispatchToWorker<T | null>({ op: 'get', dbPath, sql, params });
}

export function asyncSqliteAll<T = Record<string, unknown>>(
  sql: string,
  params: SQLInputValue[] = [],
  dbPath = ENV.SQLITE_DB_PATH
): Promise<T[]> {
  return dispatchToWorker<T[]>({ op: 'all', dbPath, sql, params });
}

export function asyncSqliteRun(
  sql: string,
  params: SQLInputValue[] = [],
  dbPath = ENV.SQLITE_DB_PATH
): Promise<{ changes: number; lastInsertRowid: number }> {
  return dispatchToWorker<{ changes: number; lastInsertRowid: number }>({
    op: 'run',
    dbPath,
    sql,
    params,
  });
}

export function asyncSqliteBatch<T extends unknown[] = unknown[]>(
  tasks: AsyncBatchTask[],
  dbPath = ENV.SQLITE_DB_PATH
): Promise<T> {
  return dispatchToWorker<T>({ op: 'batch', dbPath, tasks });
}

export async function closeAsyncSqliteWorker(): Promise<void> {
  if (globalForWorker.__avatechSqliteWorker) {
    await globalForWorker.__avatechSqliteWorker.terminate();
    globalForWorker.__avatechSqliteWorker = undefined;
  }
}
