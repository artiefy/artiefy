// Local oxlint JS plugin (loaded through `jsPlugins` in oxlint.config.ts).
// It restores two guardrails the legacy ESLint config had and oxlint has no
// native rule for:
// - `enforce-delete-with-where` / `enforce-update-with-where`: a Drizzle
//   `db.delete(table)` or `db.update(table)` chain must call `.where(...)`,
//   otherwise it deletes or overwrites every row (same behavior as
//   eslint-plugin-drizzle, without its `eslint` peer dependency).
// - `no-use-cache-directive`: forbids the `'use cache'` directive; the config
//   enables it only for the shared data layer.

const DEFAULT_OBJECT_NAMES = ['db'];

const getObjectName = (node) => {
  if (node.type === 'Identifier') {
    return node.name;
  }
  // `this.db.delete(...)`
  if (
    node.type === 'MemberExpression' &&
    !node.computed &&
    node.property.type === 'Identifier'
  ) {
    return node.property.name;
  }
  return null;
};

const chainCallsWhere = (callNode) => {
  let current = callNode;
  while (
    current.parent?.type === 'MemberExpression' &&
    current.parent.object === current
  ) {
    const member = current.parent;
    if (
      !member.computed &&
      member.property.type === 'Identifier' &&
      member.property.name === 'where'
    ) {
      return true;
    }
    if (
      member.parent?.type !== 'CallExpression' ||
      member.parent.callee !== member
    ) {
      return false;
    }
    current = member.parent;
  }
  return false;
};

const createWhereRule = (method) => ({
  meta: {
    type: 'problem',
    docs: {
      description: `Require \`.where()\` on Drizzle \`${method}\` calls`,
    },
    schema: [
      {
        type: 'object',
        properties: {
          drizzleObjectName: { type: 'array', items: { type: 'string' } },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      missingWhere: `\`{{name}}.${method}()\` without \`.where()\` ${method === 'delete' ? 'deletes' : 'updates'} every row. Add \`.where(...)\`.`,
    },
  },
  create(context) {
    const names = context.options[0]?.drizzleObjectName ?? DEFAULT_OBJECT_NAMES;
    return {
      CallExpression(node) {
        const { callee } = node;
        if (
          callee.type !== 'MemberExpression' ||
          callee.computed ||
          callee.property.type !== 'Identifier' ||
          callee.property.name !== method
        ) {
          return;
        }
        const name = getObjectName(callee.object);
        if (!name || !names.includes(name) || chainCallsWhere(node)) {
          return;
        }
        context.report({ node, messageId: 'missingWhere', data: { name } });
      },
    };
  },
});

const noUseCacheDirective = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Forbid the `use cache` directive',
    },
    schema: [],
    messages: {
      forbidden:
        'Do not use `use cache` in the shared data layer: these modules are also consumed by API routes, cron jobs and webhooks. Wrap the call in a cached function at the call site (see src/app/estudiantes/_cache/).',
    },
  },
  create(context) {
    return {
      ExpressionStatement(node) {
        const { expression } = node;
        if (
          expression.type === 'Literal' &&
          typeof expression.value === 'string' &&
          expression.value.startsWith('use cache')
        ) {
          context.report({ node, messageId: 'forbidden' });
        }
      },
    };
  },
};

const plugin = {
  meta: { name: 'artiefy' },
  rules: {
    'enforce-delete-with-where': createWhereRule('delete'),
    'enforce-update-with-where': createWhereRule('update'),
    'no-use-cache-directive': noUseCacheDirective,
  },
};

export default plugin;
