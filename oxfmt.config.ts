import { defineConfig } from 'oxfmt';
import ultracite from 'ultracite/oxfmt';

// Mirrors ixartz/Next-js-Boilerplate's oxfmt.config.ts. oxfmt has no `extends`, so the preset is spread.
export default defineConfig({
  ...ultracite,
  singleQuote: true,
  ignorePatterns: [
    ...ultracite.ignorePatterns,
    '.agents/**',
    '.claude/**',
    '.continue/**',
    '.atl/**',
    'drizzle/**',
    '*.md',
  ],
  sortImports: {
    ignoreCase: true,
    newlinesBetween: false,
    order: 'asc',
  },
  sortTailwindcss: {
    ...ultracite.sortTailwindcss,
    stylesheet: 'src/styles/globals.css',
  },
});
