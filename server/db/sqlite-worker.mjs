import { DatabaseSync } from 'node:sqlite';
import { parentPort } from 'node:worker_threads';

const dbPool = new Map();
const stmtCache = new Map();

function getWorkerDb(dbPath) {
  let db = dbPool.get(dbPath);
  if (!db) {
    db = new DatabaseSync(dbPath);
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
    db.exec('PRAGMA busy_timeout = 5000;');
    db.exec('PRAGMA temp_store = MEMORY;');
    db.exec('PRAGMA cache_size = -16000;');
    db.exec('PRAGMA mmap_size = 268435456;');
    db.exec('PRAGMA foreign_keys = ON;');
    dbPool.set(dbPath, db);
    stmtCache.set(dbPath, new Map());
  }
  return db;
}

function getPrepared(dbPath, sql) {
  const db = getWorkerDb(dbPath);
  const perDb = stmtCache.get(dbPath);
  let stmt = perDb.get(sql);
  if (!stmt) {
    stmt = db.prepare(sql);
    perDb.set(sql, stmt);
  }
  return stmt;
}

function runTask(task) {
  const { op, dbPath, sql, params = [], tasks = [] } = task;
  if (op === 'get') {
    return getPrepared(dbPath, sql).get(...params) ?? null;
  }
  if (op === 'all') {
    return getPrepared(dbPath, sql).all(...params);
  }
  if (op === 'run') {
    const info = getPrepared(dbPath, sql).run(...params);
    return {
      changes: Number(info.changes || 0),
      lastInsertRowid: Number(info.lastInsertRowid || 0),
    };
  }
  if (op === 'batch') {
    return tasks.map((item) => {
      const stmt = getPrepared(dbPath, item.sql);
      const args = item.params || [];
      if (item.op === 'get') return stmt.get(...args) ?? null;
      if (item.op === 'all') return stmt.all(...args);
      const info = stmt.run(...args);
      return {
        changes: Number(info.changes || 0),
        lastInsertRowid: Number(info.lastInsertRowid || 0),
      };
    });
  }
  throw new Error(`Unsupported worker SQL operation: ${op}`);
}

if (parentPort) {
  parentPort.on('message', (message) => {
    const { id, ...task } = message;
    try {
      const result = runTask(task);
      parentPort.postMessage({ id, ok: true, result });
    } catch (error) {
      parentPort.postMessage({
        id,
        ok: false,
        error: error instanceof Error ? error.message : 'SQLite worker error',
      });
    }
  });
}
