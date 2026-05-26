const esbuild = require('esbuild');
const path = require('path');

const isWatch = process.argv.includes('--watch');

/** @type {import('esbuild').BuildOptions} */
const buildOptions = {
  entryPoints: [path.resolve(__dirname, 'src/main.tsx')],
  outfile: path.resolve(__dirname, '../static/dist/app.js'),
  bundle: true,
  format: 'esm',
  jsx: 'automatic',
  jsxImportSource: 'preact',
  target: ['chrome100', 'firefox100', 'safari16'],
  sourcemap: true,
  minify: !isWatch,
  logLevel: 'info',
};

async function main() {
  if (isWatch) {
    const ctx = await esbuild.context(buildOptions);
    await ctx.watch();
    console.log('[esbuild] Watch mode started. Waiting for changes...');
  } else {
    await esbuild.build(buildOptions);
    console.log('[esbuild] Build completed.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
