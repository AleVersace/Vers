import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { auditFindings } from '../scripts/audit-dependencies.mjs';

const advisory = 'https://github.com/advisories/GHSA-g3hv-75wg-m249';
function report(url = advisory) {
  return { auditReportVersion: 2, vulnerabilities: {
    minimatch: { nodes: ['node_modules/minimatch'], via: [{ name: 'minimatch', url }] },
    eslint: { nodes: ['node_modules/eslint'], via: ['minimatch'] },
  } };
}

test('audit blocks every advisory, once, and evaluates inherited risk at its direct advisory', () => {
  assert.deepEqual(auditFindings(report()).failures, [`minimatch: ${advisory}`]);
  const both = report();
  both.vulnerabilities.minimatch.via.push({ name: 'minimatch', url: 'https://github.com/advisories/GHSA-new-issue' });
  both.vulnerabilities.minimatch.via.push({ name: 'minimatch', url: advisory });
  assert.deepEqual(auditFindings(both).failures, [
    `minimatch: ${advisory}`,
    'minimatch: https://github.com/advisories/GHSA-new-issue',
  ]);
  assert.deepEqual(auditFindings({ auditReportVersion: 2, vulnerabilities: {} }).failures, []);
});
test('audit fails closed on malformed responses and unresolved or cyclic-only findings', () => {
  for (const value of [{}, { error: 'registry failure' }, { auditReportVersion: 3, vulnerabilities: {} }]) {
    assert.throws(() => auditFindings(value));
  }
  const missing = report(); missing.vulnerabilities.eslint.via = ['missing'];
  assert.throws(() => auditFindings(missing));
  const empty = report(); empty.vulnerabilities.minimatch.via = [];
  assert.throws(() => auditFindings(empty));
  const noNodes = report(); noNodes.vulnerabilities.minimatch.nodes = [];
  assert.throws(() => auditFindings(noNodes));
  const malformed = report(); malformed.vulnerabilities.minimatch.via = [{ name: 'minimatch' }];
  assert.throws(() => auditFindings(malformed));
  const cyclic = report(); cyclic.vulnerabilities.minimatch.via = ['eslint'];
  assert.throws(() => auditFindings(cyclic));
});
test('updated glob retains rimraf matching APIs and rejects a pre-aborted walk', async () => {
  const require = createRequire(import.meta.url);
  const rimrafRequire = createRequire(require.resolve('rimraf'));
  const { glob, globSync } = rimrafRequire('glob');
  const options = { cwd: new URL('../', import.meta.url), nodir: true };
  assert.deepEqual(await glob('tests/dependency-audit.test.mjs', options), ['tests/dependency-audit.test.mjs']);
  assert.deepEqual(globSync('tests/dependency-audit.test.mjs', options), ['tests/dependency-audit.test.mjs']);
  await assert.rejects(glob('**/*', { ...options, signal: AbortSignal.abort(new Error('review abort')) }), /review abort/);
});
