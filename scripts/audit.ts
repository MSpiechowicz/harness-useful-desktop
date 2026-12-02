// `bun run audit`: `bun audit` with the advisories that have no fix in reach ignored. Each one is
// dev-only tooling, not shipped in the app. See docs/release-and-updater-keys.md and remove an
// entry once a fixed release is reachable. Plain `bun audit` still reports them all.

/** deepmerge <=4.3.1 prototype poisoning, through @sveltejs/vite-plugin-svelte (UI build only). */
const DEEPMERGE = ['GHSA-gcqx-w48m-w2h4'];

/**
 * glob, minimatch and tar bundled by npm under semantic-release -> @semantic-release/npm. They run
 * only in the release CI job, on archives and patterns from this repository. The latest npm
 * (12.2.3) still bundles tar ^7.5.22 and an affected glob and minimatch, so no fix is in reach.
 */
const NPM_BUNDLED = [
  // glob
  'GHSA-3g3m-2fjr-6pw4',
  'GHSA-qxr8-q827-836c',
  // minimatch
  'GHSA-g3hv-75wg-m249',
  'GHSA-c859-jr93-m5j4',
  // tar (fixed only in tar 8)
  'GHSA-25mm-r35j-6hgm',
  'GHSA-3wwj-8j6r-q339',
  'GHSA-4pf9-5fpx-xmr6',
  'GHSA-6wwr-g865-f46r',
  'GHSA-72fp-85cc-g945',
  'GHSA-7c32-79xj-j3jp',
  'GHSA-98v3-7xjr-fg83',
  'GHSA-ffhw-4r4q-5cwv',
  'GHSA-gvrf-jx37-rjv5',
  'GHSA-hqgx-p3r3-2cfg',
  'GHSA-jmj2-9c5q-vw73',
  'GHSA-mhqm-9wj8-w7r4',
  'GHSA-mpg7-vg3p-wc3m',
  'GHSA-p96f-8xj2-g85p',
  'GHSA-ph3c-p786-j4rp',
  'GHSA-qv2w-fc3h-pm27',
  'GHSA-rgjp-p5j7-w36x',
  'GHSA-wpwg-r92p-fjjh',
];

const ignored = [...DEEPMERGE, ...NPM_BUNDLED].map((id) => `--ignore=${id}`);
const audit = Bun.spawn(['bun', 'audit', ...ignored], { stdout: 'inherit', stderr: 'inherit' });

process.exit(await audit.exited);
