import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const port = parseInt(process.env.PORT || '8000', 10);
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
  const httpAdapter = app.getHttpAdapter();
  const instance = httpAdapter.getInstance();
  if (typeof instance.disable === 'function') {
    instance.disable('x-powered-by');
  }
  await app.listen(port, '127.0.0.1');
  console.log(`NestJS + TypeORM listening on http://127.0.0.1:${port}`);
}

bootstrap();
