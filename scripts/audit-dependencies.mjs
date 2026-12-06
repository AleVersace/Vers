import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// See docs/DEPENDENCY-SECURITY.md. No severity, advisory or package exclusions.
export function auditFindings(report) {
  if (report?.error || report?.auditReportVersion !== 2 ||
      !report.vulnerabilities || typeof report.vulnerabilities !== 'object') {
    throw new Error('Unsupported or failed npm audit response');
  }
  const entries = Object.entries(report.vulnerabilities);
  const failures = [];
  let directCount = 0;
  for (const [name, finding] of entries) {
    if (!Array.isArray(finding.via) || !finding.via.length ||
        !Array.isArray(finding.nodes) || !finding.nodes.length) {
      throw new Error(`Incomplete audit finding: ${name}`);
    }
    for (const via of finding.via) {
      if (typeof via === 'string') {
        if (!Object.hasOwn(report.vulnerabilities, via)) {
          throw new Error(`Unresolved audit dependency: ${via}`);
        }
        continue; // Inherited risk is evaluated at its direct advisory below.
      }
      if (!via || typeof via !== 'object' || typeof via.url !== 'string') {
        throw new Error(`Malformed advisory: ${name}`);
      }
      directCount++;
      failures.push(`${name}: ${via.url}`);
    }
  }
  if (entries.length && !directCount) throw new Error('No direct advisories in a nonempty audit report');
  return { failures: [...new Set(failures)] };
}

function main() {
  const audit = spawnSync('npm', ['audit', '--json'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (audit.error || audit.signal || ![0, 1].includes(audit.status)) {
    throw new Error('npm audit did not complete successfully');
  }
  const result = auditFindings(JSON.parse(audit.stdout));
  for (const finding of result.failures) console.error(`Unresolved vulnerability: ${finding}`);
  if (result.failures.length) process.exitCode = 1;
  else console.log('Dependency audit passed; every advisory is blocking.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
