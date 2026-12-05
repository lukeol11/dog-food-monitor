import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { heyApiPlugin } from '@hey-api/vite-plugin'
import openApiTsConfig from './openapi-ts.config'

export default defineConfig(({ command }) => ({
  plugins: [
    heyApiPlugin({
      config: { ...openApiTsConfig, watch: command === 'serve' && !process.env.VITEST },
    }),
    vue(),
    vueDevTools(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
}))
