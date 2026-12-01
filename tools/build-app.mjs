// Bundles one app entry point. Workspace packages (@shop/*) are bundled in; npm packages stay
// external and come from node_modules at run time. Bundling pino breaks its CommonJS require
// calls, which is why npm packages are not bundled.
import { build } from 'esbuild';

const [entry, outfile] = process.argv.slice(2);
if (!entry || !outfile) {
  throw new Error('usage: node build-app.mjs <entry.ts> <outfile.js>');
}

const externalNpmPackages = {
  name: 'external-npm-packages',
  setup(buildContext) {
    buildContext.onResolve({ filter: /^[^./]/ }, (args) => {
      if (args.path.startsWith('@shop/')) return undefined;
      return { path: args.path, external: true };
    });
  },
};

await build({
  entryPoints: [entry],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  plugins: [externalNpmPackages],
});
