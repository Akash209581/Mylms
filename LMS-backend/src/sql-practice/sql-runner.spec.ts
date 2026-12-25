import { runSql, sameResult } from './sql-runner';

const setup = `CREATE TABLE t (id INTEGER, name TEXT); INSERT INTO t VALUES (1,'a'),(2,'b');`;
const table = (rows: any[][]) => ({ columns: ['x'], rows, truncated: false });

describe('SQL runner', () => {
  it('returns the last result table', async () => {
    expect(await runSql(setup, 'SELECT 1; SELECT name FROM t ORDER BY id DESC')).toEqual({
      ok: true, result: { columns: ['name'], rows: [['b'], ['a']], truncated: false },
    });
  });

  it('starts every query from fresh data', async () => {
    await runSql(setup, 'DROP TABLE t');
    expect(await runSql(setup, 'SELECT count(*) FROM t')).toMatchObject({ result: { rows: [[2]] } });
  });

  it('reports SQL errors', async () => {
    expect(await runSql(setup, 'SELECT nope FROM t')).toEqual({ ok: false, error: 'no such column: nope' });
  });

  it('stops endless queries', async () => {
    const endless = 'WITH RECURSIVE c(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM c) SELECT count(*) FROM c';
    expect(await runSql(setup, endless)).toEqual({ ok: false, error: 'Your query took too long and was stopped' });
  }, 10000);

  it('limits rows and keeps working when many run at once', async () => {
    const many = 'WITH RECURSIVE c(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM c) SELECT n FROM c';
    const outcomes: any[] = await Promise.all(Array.from({ length: 8 }, () => runSql(setup, many)));
    expect(outcomes.every((o) => o.ok && o.result.truncated && o.result.rows.length === 500)).toBe(true);
  }, 20000);

  it.each([
    ['same rows, other order', [[1], [2]], [[2], [1]], false, true],
    ['other order when order matters', [[1], [2]], [[2], [1]], true, false],
    ['a duplicate row', [[1], [1]], [[1], [2]], false, false],
    ['rounding noise', [[0.1 + 0.2]], [[0.3]], false, true],
    ['NULL is not empty text', [[null]], [['']], false, false],
  ])('compares results: %s', (_name, a, b, ordered, expected) => {
    expect(sameResult(table(a), table(b), ordered)).toBe(expected);
  });
});
