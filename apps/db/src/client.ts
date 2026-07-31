import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

const isCloudDb = process.env.DATABASE_URL?.includes('supabase') || process.env.DATABASE_URL?.includes('neon') || process.env.NODE_ENV === 'production';

const client = postgres(process.env.DATABASE_URL!, {
  prepare: false,
  ssl: isCloudDb ? 'require' : false,
});
export const db = drizzle({ client, schema });
