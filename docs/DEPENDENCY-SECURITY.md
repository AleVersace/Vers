# Dependency security review

Run `npm run security:audit` after `npm ci`. CI uses the same command. It runs
`npm audit --json` and fails on any unresolved advisory at any severity, malformed
report or registry error. There are no exceptions: every advisory is blocking.
`npm audit --audit-level=low` remains useful for the unfiltered upstream report.

## Updates on 31 December 2026

- Pin `glob` to 15.0.20 and modern `minimatch` to 11.0.31. These versions
  also pull in `@isaacs/nonrecursive-glob-match` 1.1.14. ESLint keeps its
  legacy callable `minimatch` 3.1.5.
- Update the development dependency `js-yaml` to 4.3.3 within its existing
  range for [GHSA-2xrw-5p2q-h55j](https://github.com/advisories/GHSA-2xrw-5p2q-h55j).

## Updates on 26 December 2026

- Refresh transitive `semver` within the existing dependency ranges to 6.3.2
  and 7.8.6 for [GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6).

## Updates on 6 December 2026

- Update `next` and `eslint-config-next` to 16.4.6, which include the fixes for
  the Next.js advisories reported for 16.0.0 through 16.4.4.
- Pin transitive `glob` to 14.0.8 (advisories up to 14.0.5) and modern
  `minimatch` (requested major 9 or later) to 11.0.10 (advisories from 7.4.0
  through 11.0.7).
- Refresh, within the ranges their dependents request: `cross-spawn` 7.1.2,
  `fast-xml-parser` 5.12.1 and `websocket-driver` 0.8.3.
- Remove the reviewed false positive for development-only `minimatch` 3.1.5
  ([GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)). It
  expired on 2 December 2026, and npm no longer reports 3.1.5 under that
  advisory, so nothing relied on it.

## Updates on 2 November 2026

- Pin transitive `glob` to 14.0.3, which includes the fix for
  [GHSA-3g3m-2fjr-6pw4](https://github.com/isaacs/node-glob/security/advisories/GHSA-3g3m-2fjr-6pw4).
- Pin modern `minimatch` (requested major 9 or later) to 11.0.4, including the fix
  for [GHSA-g3hv-75wg-m249](https://github.com/isaacs/minimatch/security/advisories/GHSA-g3hv-75wg-m249).

## Overrides

- Preserve ESLint's legacy `minimatch` 3 API. Replacing its callable CommonJS
  export with the modern object export would break existing lint plugins, so
  the `minimatch` override applies only to requests for major 9 or later.
- Remove the `glob` and `minimatch` overrides when upstream dependencies adopt
  fixed, compatible packages. Do not use `npm audit fix --force` to downgrade or
  replace ESLint merely to clear the report.
