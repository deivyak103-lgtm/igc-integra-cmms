import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

// Nota arquitectónica (Sprint 6B):
// `typescript-eslint@8.77.0` declara peerDependency `typescript: ">=4.8.4 <6.1.0"`,
// incompatible sin `--force` con `typescript@^7.0.2` instalado en el repositorio.
// La verificación estática estricta de `.ts/.tsx` se ejecuta con `npm run typecheck` (`tsc --noEmit`),
// mientras ESLint 10 audita `**/*.{js,jsx}` (incluyendo `public/sw.js`) con reglas limpias.
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.serviceworker,
      },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      'no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^(React|_)',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
      // Reglas experimentales de React Compiler (no habilitado en vite.config.js);
      // se preservan intactas `react-hooks/rules-of-hooks` (error) y `react-hooks/exhaustive-deps` (warn).
      'react-hooks/purity': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/immutability': 'off',
    },
  },
  {
    files: [
      'src/pages/mobile/MobileFieldApp.jsx',
      'src/pages/dashboard/ExecutiveDashboard.jsx',
      'src/pages/finance/BudgetsPortal.jsx',
    ],
    rules: {
      'no-unused-vars': 'warn',
      'no-useless-assignment': 'warn',
    },
  },
])
