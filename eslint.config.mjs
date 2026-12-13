import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const nextPlugin = require('@next/eslint-plugin-next');
const reactPlugin = require('eslint-plugin-react');
const reactHooksPlugin = require('eslint-plugin-react-hooks');
const jsxA11yPlugin = require('eslint-plugin-jsx-a11y');
const nextParser = require('eslint-config-next/parser');
const globals = require('globals');

function fixupReactPlugin(plugin) {
  const patched = new WeakSet();
  for (const rule of Object.values(plugin.rules ?? {})) {
    if (!rule || typeof rule !== 'object' || patched.has(rule)) continue;
    patched.add(rule);
    const create = rule.create;
    rule.create = function (context) {
      const compatContext =
        typeof context.getFilename === 'function'
          ? context
          : Object.freeze(
              Object.create(context, {
                getCwd: { value: () => context.cwd },
                getFilename: { value: () => context.filename },
                getPhysicalFilename: { value: () => context.physicalFilename },
                getSourceCode: { value: () => context.sourceCode },
                parserOptions: { value: { ...context.languageOptions.parserOptions } },
                parserPath: { value: undefined },
              })
            );
      return create.call(this, compatContext);
    };
  }
  return plugin;
}

const config = [
  {
    ignores: ['.next/**', 'node_modules/**', 'dist/**', 'data/**', 'next-env.d.ts', 'scripts/**'],
  },
  {
    files: ['src/**/*.{js,jsx,ts,tsx}', 'server/**/*.{js,ts}'],
    plugins: {
      react: fixupReactPlugin(reactPlugin),
      'react-hooks': reactHooksPlugin,
      'jsx-a11y': jsxA11yPlugin,
      '@next/next': nextPlugin,
    },
    languageOptions: {
      parser: nextParser,
      parserOptions: {
        requireConfigFile: false,
        sourceType: 'module',
        allowImportExportEverywhere: true,
        babelOptions: {
          presets: ['next/babel'],
          caller: {
            supportsTopLevelAwait: true,
          },
        },
      },
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    settings: {
      react: {
        version: '19.0',
      },
    },
    rules: {
      ...reactPlugin.configs.recommended.rules,
      ...reactHooksPlugin.configs.recommended.rules,
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs['core-web-vitals'].rules,
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
      'react/no-unknown-property': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'jsx-a11y/alt-text': [
        'warn',
        {
          elements: ['img'],
          img: ['Image'],
        },
      ],
      'jsx-a11y/aria-props': 'warn',
      'jsx-a11y/aria-proptypes': 'warn',
      'jsx-a11y/aria-unsupported-elements': 'warn',
      'jsx-a11y/role-has-required-aria-props': 'warn',
      'jsx-a11y/role-supports-aria-props': 'warn',
    },
  },
];

export default config;
