import { defineConfig } from 'oxlint';
import core from 'ultracite/oxlint/core';
import next from 'ultracite/oxlint/next';
import react from 'ultracite/oxlint/react';

// Progressive migration (Ultracite docs): rules the legacy code still breaks,
// turned off after the presets so `ultracite check` passes. This is debt, not policy:
// turn them back on one at a time (remove the line, run `npm run lint:fix`, fix the rest).
const progressiveMigration = {
  'arrow-body-style': 'off',
  complexity: 'off',
  curly: 'off',
  'default-case': 'off',
  eqeqeq: 'off',
  'func-names': 'off',
  'import/consistent-type-specifier-style': 'off',
  'import/first': 'off',
  'import/no-cycle': 'off',
  'import/no-duplicates': 'off',
  'import/no-named-as-default': 'off',
  'import/no-named-as-default-member': 'off',
  'jsx-a11y/anchor-has-content': 'off',
  'jsx-a11y/anchor-is-valid': 'off',
  'jsx-a11y/click-events-have-key-events': 'off',
  'jsx-a11y/control-has-associated-label': 'off',
  'jsx-a11y/html-has-lang': 'off',
  'jsx-a11y/iframe-has-title': 'off',
  'jsx-a11y/interactive-supports-focus': 'off',
  'jsx-a11y/label-has-associated-control': 'off',
  'jsx-a11y/media-has-caption': 'off',
  'jsx-a11y/no-noninteractive-element-interactions': 'off',
  'jsx-a11y/no-noninteractive-element-to-interactive-role': 'off',
  'jsx-a11y/no-noninteractive-tabindex': 'off',
  'jsx-a11y/no-static-element-interactions': 'off',
  'jsx-a11y/prefer-tag-over-role': 'off',
  'logical-assignment-operators': 'off',
  'nextjs/no-html-link-for-pages': 'off',
  'no-alert': 'off',
  'no-await-in-loop': 'off',
  'no-bitwise': 'off',
  'no-control-regex': 'off',
  'no-div-regex': 'off',
  'no-duplicate-imports': 'off',
  'no-else-return': 'off',
  'no-empty': 'off',
  'no-empty-function': 'off',
  'no-eq-null': 'off',
  'no-inner-declarations': 'off',
  'no-labels': 'off',
  'no-lone-blocks': 'off',
  'no-lonely-if': 'off',
  'no-loop-func': 'off',
  'no-multi-assign': 'off',
  'no-nested-ternary': 'off',
  'no-new': 'off',
  'no-param-reassign': 'off',
  'no-plusplus': 'off',
  'no-promise-executor-return': 'off',
  'no-redeclare': 'off',
  'no-shadow': 'off',
  'no-unexpected-multiline': 'off',
  'no-unmodified-loop-condition': 'off',
  'no-unneeded-ternary': 'off',
  'no-unused-vars': 'off',
  'no-use-before-define': 'off',
  'no-useless-catch': 'off',
  'no-useless-escape': 'off',
  'no-useless-rename': 'off',
  'no-useless-return': 'off',
  'no-void': 'off',
  'node/callback-return': 'off',
  'object-shorthand': 'off',
  'one-var': 'off',
  'operator-assignment': 'off',
  'oxc/branches-sharing-code': 'off',
  'oxc/no-async-endpoint-handlers': 'off',
  'oxc/no-barrel-file': 'off',
  'prefer-destructuring': 'off',
  'prefer-exponentiation-operator': 'off',
  'prefer-object-has-own': 'off',
  'prefer-promise-reject-errors': 'off',
  'prefer-template': 'off',
  'preserve-caught-error': 'off',
  'promise/always-return': 'off',
  'promise/avoid-new': 'off',
  'promise/catch-or-return': 'off',
  'promise/no-nesting': 'off',
  'promise/param-names': 'off',
  'promise/prefer-await-to-callbacks': 'off',
  'promise/prefer-catch': 'off',
  radix: 'off',
  'react/button-has-type': 'off',
  'react/display-name': 'off',
  'react/exhaustive-effect-dependencies': 'off',
  'react/hook-use-state': 'off',
  'react/iframe-missing-sandbox': 'off',
  'react/immutability': 'off',
  'react/invariant': 'off',
  'react/jsx-curly-brace-presence': 'off',
  'react/jsx-handler-names': 'off',
  'react/jsx-no-constructed-context-values': 'off',
  'react/jsx-no-useless-fragment': 'off',
  'react/jsx-pascal-case': 'off',
  'react/memo-dependencies': 'off',
  'react/no-clone-element': 'off',
  'react/no-danger': 'off',
  'react/no-deriving-state-in-effects': 'off',
  'react/no-object-type-as-default-prop': 'off',
  'react/purity': 'off',
  'react/self-closing-comp': 'off',
  'react/set-state-in-effect': 'off',
  'react/todo': 'off',
  'require-await': 'off',
  'require-unicode-regexp': 'off',
  'sort-vars': 'off',
  'typescript/array-type': 'off',
  'typescript/consistent-generic-constructors': 'off',
  'typescript/consistent-indexed-object-style': 'off',
  'typescript/consistent-return': 'off',
  'typescript/consistent-type-exports': 'off',
  'typescript/consistent-type-imports': 'off',
  'typescript/dot-notation': 'off',
  'typescript/method-signature-style': 'off',
  'typescript/no-base-to-string': 'off',
  'typescript/no-confusing-void-expression': 'off',
  'typescript/no-deprecated': 'off',
  'typescript/no-duplicate-type-constituents': 'off',
  'typescript/no-dynamic-delete': 'off',
  'typescript/no-explicit-any': 'off',
  'typescript/no-floating-promises': 'off',
  'typescript/no-import-type-side-effects': 'off',
  'typescript/no-inferrable-types': 'off',
  'typescript/no-meaningless-void-operator': 'off',
  'typescript/no-misused-spread': 'off',
  'typescript/no-non-null-asserted-nullish-coalescing': 'off',
  'typescript/no-non-null-assertion': 'off',
  'typescript/no-redundant-type-constituents': 'off',
  'typescript/no-unnecessary-boolean-literal-compare': 'off',
  'typescript/no-unnecessary-template-expression': 'off',
  'typescript/no-unnecessary-type-arguments': 'off',
  'typescript/no-unnecessary-type-assertion': 'off',
  'typescript/no-unnecessary-type-conversion': 'off',
  'typescript/no-unnecessary-type-parameters': 'off',
  'typescript/no-unsafe-argument': 'off',
  'typescript/no-unsafe-class-instance-assignment': 'off',
  'typescript/no-unsafe-return': 'off',
  'typescript/no-unsafe-type-assertion': 'off',
  'typescript/no-useless-default-assignment': 'off',
  'typescript/no-useless-empty-export': 'off',
  'typescript/non-nullable-type-assertion-style': 'off',
  'typescript/only-throw-error': 'off',
  'typescript/parameter-properties': 'off',
  'typescript/prefer-find': 'off',
  'typescript/prefer-includes': 'off',
  'typescript/prefer-nullish-coalescing': 'off',
  'typescript/prefer-promise-reject-errors': 'off',
  'typescript/prefer-readonly': 'off',
  'typescript/prefer-reduce-type-parameter': 'off',
  'typescript/prefer-string-starts-ends-with': 'off',
  'typescript/promise-function-async': 'off',
  'typescript/require-array-sort-compare': 'off',
  'typescript/restrict-template-expressions': 'off',
  'typescript/return-await': 'off',
  'typescript/switch-exhaustiveness-check': 'off',
  'typescript/use-unknown-in-catch-callback-variable': 'off',
  'unicorn/catch-error-name': 'off',
  'unicorn/consistent-date-clone': 'off',
  'unicorn/consistent-existence-index-check': 'off',
  'unicorn/consistent-function-scoping': 'off',
  'unicorn/custom-error-definition': 'off',
  'unicorn/empty-brace-spaces': 'off',
  'unicorn/error-message': 'off',
  'unicorn/escape-case': 'off',
  'unicorn/new-for-builtins': 'off',
  'unicorn/no-array-for-each': 'off',
  'unicorn/no-array-reduce': 'off',
  'unicorn/no-array-reverse': 'off',
  'unicorn/no-array-sort': 'off',
  'unicorn/no-await-expression-member': 'off',
  'unicorn/no-empty-file': 'off',
  'unicorn/no-hex-escape': 'off',
  'unicorn/no-immediate-mutation': 'off',
  'unicorn/no-lonely-if': 'off',
  'unicorn/no-negated-condition': 'off',
  'unicorn/no-single-promise-in-promise-methods': 'off',
  'unicorn/no-typeof-undefined': 'off',
  'unicorn/no-unreadable-array-destructuring': 'off',
  'unicorn/no-useless-collection-argument': 'off',
  'unicorn/no-useless-fallback-in-spread': 'off',
  'unicorn/no-useless-length-check': 'off',
  'unicorn/no-useless-promise-resolve-reject': 'off',
  'unicorn/no-useless-switch-case': 'off',
  'unicorn/no-useless-undefined': 'off',
  'unicorn/no-zero-fractions': 'off',
  'unicorn/numeric-separators-style': 'off',
  'unicorn/prefer-add-event-listener': 'off',
  'unicorn/prefer-array-find': 'off',
  'unicorn/prefer-array-some': 'off',
  'unicorn/prefer-at': 'off',
  'unicorn/prefer-code-point': 'off',
  'unicorn/prefer-default-parameters': 'off',
  'unicorn/prefer-dom-node-append': 'off',
  'unicorn/prefer-dom-node-dataset': 'off',
  'unicorn/prefer-dom-node-remove': 'off',
  'unicorn/prefer-export-from': 'off',
  'unicorn/prefer-logical-operator-over-ternary': 'off',
  'unicorn/prefer-math-trunc': 'off',
  'unicorn/prefer-module': 'off',
  'unicorn/prefer-native-coercion-functions': 'off',
  'unicorn/prefer-node-protocol': 'off',
  'unicorn/prefer-number-coercion': 'off',
  'unicorn/prefer-number-properties': 'off',
  'unicorn/prefer-optional-catch-binding': 'off',
  'unicorn/prefer-query-selector': 'off',
  'unicorn/prefer-regexp-test': 'off',
  'unicorn/prefer-response-static-json': 'off',
  'unicorn/prefer-set-has': 'off',
  'unicorn/prefer-single-call': 'off',
  'unicorn/prefer-spread': 'off',
  'unicorn/prefer-string-replace-all': 'off',
  'unicorn/prefer-string-slice': 'off',
  'unicorn/prefer-string-starts-ends-with': 'off',
  'unicorn/prefer-structured-clone': 'off',
  'unicorn/prefer-ternary': 'off',
  'unicorn/prefer-type-error': 'off',
  'unicorn/require-module-specifiers': 'off',
  'unicorn/switch-case-braces': 'off',
  'unicorn/text-encoding-identifier-case': 'off',
  yoda: 'off',
} as const;

// Mirrors ixartz/Next-js-Boilerplate's oxlint.config.ts.
export default defineConfig({
  env: core.env,
  extends: [core, react, next],
  // Local guardrails oxlint has no native rule for (see lint/artiefy-guards.js).
  // JS plugins are alpha in oxlint: if an upgrade breaks them, lint fails loudly.
  jsPlugins: [{ name: 'artiefy', specifier: './lint/artiefy-guards.js' }],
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
    // Boilerplate: ['error', 'type'] (use `type` instead of `interface`). Progressive migration: legacy code uses interfaces
    'typescript/consistent-type-definitions': 'off',
    'typescript/no-misused-promises': 'off', // React Hook Form's handleSubmit returns a Promise-typed handler
    'typescript/strict-void-return': 'off', // Allow functions returning Promise<void> where void functions are expected
    'typescript/prefer-regexp-exec': 'off', // Allow use of String#match

    'prefer-named-capture-group': 'off', // Allow unnamed capture groups in regexes

    'react/function-component-definition': 'off', // Allow function declarations and arrow components
    'react/no-unstable-nested-components': 'off', // Allow inline render props

    'unicorn/filename-case': 'off', // Impossible to enforce consistent filename case due to multiple conventions

    // --- JSDoc Rules ---
    'jsdoc/require-param': 'off', // Boilerplate: error. Progressive migration
    'jsdoc/require-param-description': 'error',
    'jsdoc/require-returns': 'off', // Boilerplate: error. Progressive migration
    'jsdoc/require-returns-description': 'error',

    ...progressiveMigration,

    // Carried from the legacy ESLint config (eslint-plugin-drizzle): a Drizzle
    // delete or update without `.where()` touches every row.
    'artiefy/enforce-delete-with-where': [
      'error',
      { drizzleObjectName: ['db'] },
    ],
    'artiefy/enforce-update-with-where': [
      'error',
      { drizzleObjectName: ['db'] },
    ],
  },
  overrides: [
    {
      // Carried from the legacy ESLint config: the shared data layer is also used
      // by API routes, cron jobs and webhooks, so cache at the call site instead.
      files: ['src/server/**/*.{ts,tsx}', 'src/models/**/*.{ts,tsx}'],
      rules: {
        'artiefy/no-use-cache-directive': 'error',
      },
    },
    {
      // Carried from the legacy ESLint config: the server layer, API routes and
      // shared helpers were verified free of floating promises, so the rule stays
      // gated there even while it is debt elsewhere. A dropped promise here is a
      // PayU confirmation, Drizzle write, S3 upload or webhook failing silently.
      files: [
        'src/server/**/*.{ts,tsx}',
        'src/app/api/**/*.{ts,tsx}',
        'src/lib/**/*.{ts,tsx}',
        'src/models/**/*.{ts,tsx}',
        'src/utils/**/*.{ts,tsx}',
      ],
      rules: {
        'typescript/no-floating-promises': 'error',
      },
    },
    {
      // Carried from the legacy ESLint config: narrow carve-out, not debt.
      // `_EducatorsList` in this file is defined but never rendered (kept on
      // purpose); its leading underscore stops it reading as a component, so the
      // hook rules flag its `useState` calls. Every other file keeps them on.
      // Delete this block when `_EducatorsList` is removed or renamed into use.
      files: ['src/app/dashboard/super-admin/**/CourseDetail.tsx'],
      rules: {
        'react-hooks/rules-of-hooks': 'off',
        'react/hooks': 'off',
      },
    },
  ],
  options: {
    typeAware: true,
    reportUnusedDisableDirectives: 'error',
  },
});
