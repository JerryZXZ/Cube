import { expect, it } from 'vitest';
import { runChecks } from '../../src/selftest/checks';
import { solveFacelets } from '../../src/solver/solve';

it('App 內自我檢測的所有檢查在 Node 環境也全部通過', async () => {
  const results = await runChecks({ solve: async (f, o) => solveFacelets(f, o), randomCount: 10 });
  for (const r of results) expect(r, `${r.name}：${r.detail}`).toMatchObject({ pass: true });
});
