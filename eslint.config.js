import createEslintConfig from '@kvnann/gastroflow-config/eslint';
import reactRefresh from 'eslint-plugin-react-refresh';

export default [
  {
    ignores: [
      'eslint.config.js',
      'public/**',
      'dist/**',
      'node_modules/**',
      'coverage/**',
      'src/routeTree.gen.ts',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  ...createEslintConfig({ tsconfigRootDir: import.meta.dirname, react: true }),
  reactRefresh.configs.vite,
  {
    // Route modules export the `Route` object next to their page component by design.
    files: ['src/routes/**/*.tsx', 'src/router.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  {
    // shadcn components export variant helpers next to the components by design.
    files: ['src/components/ui/**/*.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
];
