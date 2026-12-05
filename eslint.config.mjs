import cspellRecommended from '@cspell/eslint-plugin/recommended'
import pluginVitest from '@vitest/eslint-plugin'
import skipFormatting from 'eslint-config-prettier/flat'
import pluginOxlint from 'eslint-plugin-oxlint'
import { defineConfig, globalIgnores } from 'eslint/config'
import { fileURLToPath } from 'node:url'
import tseslint from 'typescript-eslint'

const SOURCE_FILES = '**/*.{vue,ts,mts,cts,tsx,js,mjs,cjs}'

export const ignores = globalIgnores([
  '**/dist/**',
  '**/dist-ssr/**',
  '**/coverage/**',
  '**/src/client/**',
  '**/src/generated/**',
])

export const tests = {
  ...pluginVitest.configs.recommended,
  files: ['**/__tests__/**', '**/tests/**'],
}

export const spelling = { ...cspellRecommended, name: 'shared/spelling', files: [SOURCE_FILES] }

export const last = [
  ...pluginOxlint.buildFromOxlintConfigFile(
    fileURLToPath(new URL('./.oxlintrc.json', import.meta.url)),
  ),
  skipFormatting,
]

export default defineConfig(
  ignores,
  {
    files: ['**/*.{ts,mts,cts,tsx}'],
    extends: [tseslint.configs.recommended],
    languageOptions: { parserOptions: { tsconfigRootDir: import.meta.dirname } },
  },
  tests,
  spelling,
  ...last,
)
