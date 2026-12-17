import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';

export const user = '11111111-1111-4111-8111-111111111111';
const sql = name => readFile(new URL('../supabase/'+name+'.sql', import.meta.url), 'utf8');

export async function createSampleDB() {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key,email text);
    create function auth.uid() returns uuid language sql as $$select '${user}'::uuid$$;
    insert into auth.users values ('${user}','staff@example.test');
  `);
  // PostgreSQL includes gen_random_uuid. No extension required for these tests.
  await db.exec((await sql('schema')).replace('create extension if not exists pgcrypto;', ''));
  await db.exec(await sql('add_inventory_locations'));
  await db.exec(await sql('add_inventory_images'));
  await db.exec(`
    insert into public.members (user_id,email,role) values (auth.uid(),'staff@example.test','staff');
    insert into public.inventory (model,sku,size,cost,price,quantity,location,supplier) values
      ('Nike Vomero 5 Photon Dust','FD0884 025','6W',3500,6495,2,'Warehouse','Sample'),
      ('Adizero Evo SL Sandstone','KI6915','10',3300,5495,1,'COP Garden','Sample'),
      ('Adidas Samba White Black','B75806','9',2100,3995,0,'Warehouse','Sample');
  `);
  await db.exec(await sql('add_box_labels'));
  return db;
}
