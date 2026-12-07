import { NestFactory } from '@nestjs/core'
import { writeFile } from 'node:fs/promises'
import { AppModule } from './app.module.js'
import { createOpenApiDocument } from './swagger.js'

const outFile = process.argv[2] ?? 'openapi.json'
const app = await NestFactory.create(AppModule, { preview: true, logger: ['error'] })
await writeFile(outFile, JSON.stringify(createOpenApiDocument(app), null, 2))
await app.close()
console.log(`Wrote ${outFile}`)
