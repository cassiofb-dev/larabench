import { DataSource } from 'typeorm';
import { ALL_ENTITIES } from './entities';

export const DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://larabench:larabench@127.0.0.1:5432/larabench';

export function createDataSource() {
  return new DataSource({
    type: 'postgres',
    url: DATABASE_URL,
    entities: ALL_ENTITIES,
    synchronize: false,
    logging: false,
    extra: {
      max: parseInt(process.env.DB_POOL_SIZE || '20', 10),
    },
  });
}
