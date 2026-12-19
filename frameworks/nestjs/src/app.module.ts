import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { DATABASE_URL } from './data-source';
import { ALL_ENTITIES } from './entities';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: DATABASE_URL,
      entities: ALL_ENTITIES,
      synchronize: false,
      logging: false,
      extra: {
        max: parseInt(process.env.DB_POOL_SIZE || '20', 10),
      },
    }),
    TypeOrmModule.forFeature(ALL_ENTITIES),
  ],
  controllers: [AppController],
})
export class AppModule {}
