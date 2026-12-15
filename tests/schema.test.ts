// Runs the real migration in an in-process Postgres, with Supabase's auth schema stubbed.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, expect, it } from 'vitest';

const OWNER = '00000000-0000-0000-0000-000000000001';
const CUST = '00000000-0000-0000-0000-000000000002';
const STRANGER = '00000000-0000-0000-0000-000000000003';
const ADMIN = '00000000-0000-0000-0000-000000000004';
let db: PGlite; let shop: string; let rice: string; let milk: string; let order: string;

async function as<T = any>(uid: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [uid ?? '']);
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}
const place = (uid: string | null, items: unknown) =>
  as<{ id: string }>(uid, `select place_order($1,$2::jsonb,'Ravi','9876543210','12 Temple Street','cod') id`, [shop, JSON.stringify(items)]);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    insert into auth.users values ('${OWNER}'),('${CUST}'),('${STRANGER}'),('${ADMIN}');`);
  await db.exec(readFileSync('supabase/migrations/0001_init.sql', 'utf8'));
  await db.query('insert into admins values ($1)', [ADMIN]);
  shop = (await as(OWNER, `insert into shops (owner_id,name,category,area,delivery_fee,min_order,fssai_number)
    values ($1,'Sri Kirana','grocery','Main Road',2000,5000,'12345678901234') returning id`, [OWNER]))[0].id;
  [rice, milk] = (await as(OWNER, `insert into products (shop_id,name,unit,price,in_stock)
    values ($1,'Rice','1 kg',6000,true),($1,'Milk','500 ml',2900,false) returning id`, [shop])).map((r: any) => r.id) as [string, string];
});

it('hides a new shop until an admin approves it', async () => {
  expect(await as(null, 'select * from shops')).toHaveLength(0);
  await expect(as(OWNER, `select set_shop_status($1,'live')`, [shop])).rejects.toThrow('Admins only');
  await expect(as(OWNER, `update shops set status='live' where id=$1`, [shop])).rejects.toThrow('permission denied');
  await as(ADMIN, `select set_shop_status($1,'live')`, [shop]);
  expect(await as(null, 'select * from shops')).toHaveLength(1);
});

it('blocks a food shop without FSSAI from going live', async () => {
  const [s] = await as(OWNER, `insert into shops (owner_id,name,category,area) values ($1,'Tiffins','food','X') returning id`, [OWNER]);
  await expect(as(ADMIN, `select set_shop_status($1,'live')`, [s.id])).rejects.toThrow('food_needs_fssai');
});

it('refuses orders while closed, then prices them on the server', async () => {
  await expect(place(CUST, [{ product_id: rice, qty: 2 }])).rejects.toThrow('closed');
  await as(OWNER, 'update shops set is_open=true where id=$1', [shop]);
  order = (await place(CUST, [{ product_id: rice, qty: 2, price: 1 }]))[0]!.id;
  expect((await as(CUST, 'select total, status from orders'))[0]).toEqual({ total: 14000, status: 'placed' });
});

it.each([
  ['out of stock', () => [{ product_id: milk, qty: 3 }], 'no longer available'],
  ['negative quantity', () => [{ product_id: rice, qty: -2 }], 'Invalid quantity'],
  ['empty cart', () => [], 'Cart is empty'],
])('refuses %s', async (_n, items, msg) => { await expect(place(CUST, items())).rejects.toThrow(msg); });

it('needs sign-in to order', async () => { await expect(place(null, [{ product_id: rice, qty: 2 }])).rejects.toThrow('permission denied'); });

it('refuses the same product listed twice', async () => {
  await expect(place(CUST, [{ product_id: rice, qty: 1 }, { product_id: rice, qty: 1 }])).rejects.toThrow();
});

it('keeps orders private to the customer and the shop', async () => {
  expect(await as(STRANGER, 'select * from orders')).toHaveLength(0);
  expect(await as(STRANGER, 'select * from order_items')).toHaveLength(0);
  expect(await as(OWNER, 'select * from orders')).toHaveLength(1);
  await expect(as(CUST, `update orders set status='delivered'`)).rejects.toThrow('permission denied');
});

it('enforces order steps', async () => {
  await expect(as(STRANGER, `select advance_order($1,'accepted')`, [order])).rejects.toThrow('not allowed');
  await expect(as(OWNER, `select advance_order($1,'delivered')`, [order])).rejects.toThrow('not allowed');
  await as(OWNER, `select advance_order($1,'accepted')`, [order]);
  await expect(as(CUST, `select advance_order($1,'cancelled')`, [order])).rejects.toThrow('not allowed');
  await as(OWNER, `select advance_order($1,'out_for_delivery')`, [order]);
  await as(OWNER, `select advance_order($1,'delivered')`, [order]);
});

it('does not let one owner touch another shop', async () => {
  expect(await as(STRANGER, 'update products set price=1 where shop_id=$1 returning id', [shop])).toHaveLength(0);
});

it('keeps old orders unchanged when a price changes', async () => {
  await as(OWNER, 'update products set price=9900 where id=$1', [rice]);
  expect((await as(CUST, 'select price from order_items'))[0]).toEqual({ price: 6000 });
});
