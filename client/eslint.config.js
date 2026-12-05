import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import pluginVue from 'eslint-plugin-vue'
import { ignores, last, spelling, tests } from '../eslint.config.mjs'

export default defineConfigWithVueTs(
  { name: 'client/files-to-lint', files: ['**/*.{vue,ts,mts,tsx}'] },
  ignores,
  ...pluginVue.configs['flat/essential'],
  vueTsConfigs.recommended,
  tests,
  spelling,
  ...last,
)
