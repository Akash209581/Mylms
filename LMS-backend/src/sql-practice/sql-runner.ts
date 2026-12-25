import { Worker } from 'worker_threads';

export interface SqlResult { columns: string[]; rows: any[][]; truncated: boolean }
export type SqlOutcome = { ok: true; result: SqlResult | null } | { ok: false; error: string };

const TIME_LIMIT_MS = 4000;
const MAX_ROWS = 500;
const MAX_PARALLEL = 3;

// Each query gets a new worker holding a new in-memory SQLite (WebAssembly) database.
// It has no route to the application database, files or network, and is killed on timeout.
const WORKER = `
const { parentPort, workerData: d } = require('worker_threads');
require(d.library)().then((SQL) => {
  const db = new SQL.Database();
  try { db.run(d.setup); } catch (e) { return parentPort.postMessage({ ok: false, error: 'Table setup: ' + e.message }); }
  try {
    let result = null;
    for (const statement of db.iterateStatements(d.query)) {
      const rows = [];
      let truncated = false;
      while (statement.step()) {
        if (rows.length >= d.maxRows) { truncated = true; break; }
        rows.push(statement.get().map((v) => (v instanceof Uint8Array ? '[binary]' : typeof v === 'string' ? v.slice(0, 2000) : v)));
      }
      const columns = statement.getColumnNames();
      if (columns.length) result = { columns, rows, truncated };
    }
    parentPort.postMessage({ ok: true, result });
  } catch (e) { parentPort.postMessage({ ok: false, error: String(e.message || e) }); }
}).catch((e) => parentPort.postMessage({ ok: false, error: 'The SQL runner could not start' }));
`;

let running = 0;
const waiting: (() => void)[] = [];

/** Runs `query` after `setup` and returns its last result table. */
export async function runSql(setup: string, query: string): Promise<SqlOutcome> {
  if (running >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  else running++;
  try {
    return await new Promise<SqlOutcome>((resolve) => {
      const worker = new Worker(WORKER, {
        eval: true, env: {}, stdout: true, stderr: true,
        resourceLimits: { maxOldGenerationSizeMb: 128, maxYoungGenerationSizeMb: 32 },
        workerData: { library: require.resolve('sql.js'), setup, query, maxRows: MAX_ROWS },
      });
      const finish = (outcome: SqlOutcome) => { clearTimeout(timer); resolve(outcome); void worker.terminate(); };
      const timer = setTimeout(() => finish({ ok: false, error: 'Your query took too long and was stopped' }), TIME_LIMIT_MS);
      worker.once('message', finish);
      worker.once('error', () => finish({ ok: false, error: 'Your query used too much memory or crashed' }));
      worker.once('exit', () => finish({ ok: false, error: 'Your query stopped unexpectedly' }));
    });
  } finally {
    // Hand the slot straight to the next in line, or free it.
    const next = waiting.shift();
    if (next) next(); else running--;
  }
}

/** Column names may differ. Row order only counts when the question asks for one. */
export function sameResult(a: SqlResult | null, b: SqlResult | null, orderMatters: boolean): boolean {
  if (!a || !b || a.truncated || b.truncated) return false;
  if (a.columns.length !== b.columns.length || a.rows.length !== b.rows.length) return false;
  const key = (row: any[]) => JSON.stringify(row.map((v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v)));
  const left = a.rows.map(key), right = b.rows.map(key);
  if (!orderMatters) { left.sort(); right.sort(); }
  return left.every((row, i) => row === right[i]);
}
