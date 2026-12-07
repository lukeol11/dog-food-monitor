import type { UserConfig } from '@hey-api/openapi-ts'

export default {
  input: process.env.OPENAPI_INPUT ?? 'http://localhost:3000/api-json',
  output: 'src/client',
  plugins: [{ name: '@hey-api/client-fetch', baseUrl: '/api' }],
} satisfies UserConfig
