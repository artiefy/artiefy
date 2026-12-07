// lint-staged.config.mjs
// Pre-commit: Ultracite (oxlint + oxfmt) fixes staged files.
// Type checking runs on pre-push (`npm run check`) to avoid blocking commits.

const config = {
  '*.{js,jsx,ts,tsx,mjs,cjs,mts,cts,json,jsonc,css,scss,md,mdx,yml,yaml,html}':
    ['ultracite fix'],
};

export default config;
