import { defineConfig } from 'oxlint';
import core from 'ultracite/oxlint/core';
import next from 'ultracite/oxlint/next';
import react from 'ultracite/oxlint/react';

// Mirrors ixartz/Next-js-Boilerplate's oxlint.config.ts.
export default defineConfig({
  env: core.env,
  extends: [core, react, next],
  ignorePatterns: [
    ...core.ignorePatterns,
    // Agent tooling, not part of the app
    '.agents/**',
    '.claude/**',
    '.continue/**',
    '.atl/**',
    // Generated, vendored or non-app code
    '.github/**',
    'Docs/**',
    'drizzle/**',
    'public/**',
    'scripts/**',
    'videos/**',
    'src/components/admin/ui/**',
    'src/components/educadores/ui/**',
    'src/components/estudiantes/ui/**',
    'src/components/reactbits/**',
    'src/components/super-admin/ui/**',
  ],
  rules: {
    'no-warning-comments': 'off', // Allow TODO and FIXME comments
    'no-inline-comments': 'off', // Allow nearby comments

    'sort-keys': 'off',
    'func-style': 'off',

    'typescript/no-unsafe-assignment': 'off', // Allow implicit `any` assignments
    'typescript/no-unsafe-call': 'off', // Allow implicit `any` calls
    'typescript/no-unsafe-member-access': 'off', // Allow member access on implicit `any` values
    'typescript/strict-boolean-expressions': 'off', // Allow non-boolean conditional checks
    'typescript/consistent-type-definitions': ['error', 'type'], // Use `type` instead of `interface`
    'typescript/no-misused-promises': 'off', // React Hook Form's handleSubmit returns a Promise-typed handler
    'typescript/strict-void-return': 'off', // Allow functions returning Promise<void> where void functions are expected
    'typescript/prefer-regexp-exec': 'off', // Allow use of String#match

    'prefer-named-capture-group': 'off', // Allow unnamed capture groups in regexes

    'react/function-component-definition': 'off', // Allow function declarations and arrow components
    'react/no-unstable-nested-components': 'off', // Allow inline render props

    'unicorn/filename-case': 'off', // Impossible to enforce consistent filename case due to multiple conventions

    // --- JSDoc Rules ---
    'jsdoc/require-param': 'error',
    'jsdoc/require-param-description': 'error',
    'jsdoc/require-returns': 'error',
    'jsdoc/require-returns-description': 'error',
  },
  options: {
    typeAware: true,
    reportUnusedDisableDirectives: 'error',
  },
});
