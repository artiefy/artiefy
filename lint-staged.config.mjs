// lint-staged.config.mjs
// Pre-commit: Ultracite (oxlint + oxfmt) fixes staged files, then TypeScript checks the project.

const config = {
  '*.{js,jsx,ts,tsx,mjs,cjs,mts,cts,json,jsonc,css,scss,md,mdx,yml,yaml,html}':
    ['ultracite fix'],

  // TypeScript type checking runs on the whole project, not only staged files
  '*.{js,jsx,ts,tsx,mjs,cjs,mts,cts}': () => 'tsc --noEmit',
};

export default config;
