import type { INestApplication } from '@nestjs/common'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'

export function createOpenApiDocument(app: INestApplication) {
  const config = new DocumentBuilder().setTitle('Dog Food Monitor').addBearerAuth().build()
  return SwaggerModule.createDocument(app, config)
}
