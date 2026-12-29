import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {randomBytes,scryptSync} from 'node:crypto';
import {products,recipes,settings,guides} from './seed';
import {migrateProduct,migrateSettings,migrateRecipe} from './catalog-migration';
import {unifyAdminData} from './shared/admin-migration.cjs';
import {defaultVoucherTypes} from './shared/vouchers.cjs';
type Connection={query:<T=Record<string,unknown>>(sql:string,values?:unknown[])=>Promise<{rows:T[]}>;release?:()=>void};
type Database={query:Connection['query'];transaction:<T>(fn:(c:Connection)=>Promise<T>)=>Promise<T>;close:()=>Promise<void>};
declare global {var shopDatabase:Promise<Database>|undefined;}
export function passwordHash(value:string){const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(value,salt,64).toString('hex');}
const schema=`
CREATE TABLE IF NOT EXISTS migrations (version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS catalog_migration_backups (version integer PRIMARY KEY, snapshot jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS products (id text PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS pot_base_rules (pot_id text PRIMARY KEY REFERENCES products(id), base_id text NOT NULL REFERENCES products(id), pricing text NOT NULL CHECK (pricing IN ('included','separate')), CHECK (pot_id <> base_id));
CREATE INDEX IF NOT EXISTS pot_base_base_idx ON pot_base_rules(base_id);
CREATE TABLE IF NOT EXISTS recipes (id text PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS guides (id text PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS settings (id integer PRIMARY KEY CHECK (id=1), data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS admins (id integer PRIMARY KEY, password_hash text NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token_hash text PRIMARY KEY, expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS quotes (id text PRIMARY KEY, public_data jsonb NOT NULL, private_data jsonb NOT NULL, expires_at timestamptz NOT NULL, revision integer NOT NULL);
CREATE TABLE IF NOT EXISTS orders (id text PRIMARY KEY, code text UNIQUE NOT NULL, access_token text UNIQUE NOT NULL, idempotency_key text UNIQUE NOT NULL, request_hash text NOT NULL, status text NOT NULL DEFAULT 'new', customer jsonb NOT NULL, snapshot jsonb NOT NULL, confirmed_total bigint, delivery_fee bigint, staff_note text NOT NULL DEFAULT '', confirmation_note text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS order_items (order_id text REFERENCES orders(id), position integer NOT NULL, data jsonb NOT NULL, PRIMARY KEY(order_id,position));
CREATE TABLE IF NOT EXISTS order_events (id bigserial PRIMARY KEY, order_id text REFERENCES orders(id), status text NOT NULL, public_note text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS admin_audit (id bigserial PRIMARY KEY, action text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS order_created_idx ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS session_expiry_idx ON sessions(expires_at);
`;
async function open():Promise<Database>{
 let db:Database;
 if(process.env.DATABASE_URL){
   const {Pool}=await import('pg');const pool=new Pool({connectionString:process.env.DATABASE_URL,max:8});
   db={query:async(sql,values)=>pool.query(sql,values) as never,close:()=>pool.end(),transaction:async fn=>{const c=await pool.connect();try{await c.query('BEGIN');const result=await fn(c as Connection);await c.query('COMMIT');return result;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}};
 }else{
   if(process.env.NODE_ENV==='production'&&process.env.ALLOW_LOCAL_DB!=='1')throw new Error('Production cần cấu hình DATABASE_URL cho PostgreSQL riêng.');
   const dir=path.resolve(/* turbopackIgnore: true */ process.env.SHOP_DB_DIR||'.local/database');await mkdir(/* turbopackIgnore: true */ dir,{recursive:true});const {PGlite}=await import('@electric-sql/pglite');const pg=new PGlite(dir);await pg.waitReady;
   db={query:async(sql,values)=>pg.query(sql,values) as never,close:()=>pg.close(),transaction:async fn=>pg.transaction(async tx=>fn({query:async(sql,values)=>tx.query(sql,values) as never}))};
 }
 try{await db.transaction(async c=>{
   // Một khóa migration chung cũng ngăn hai worker khởi tạo seed đồng thời.
   if(process.env.DATABASE_URL)await c.query('SELECT pg_advisory_xact_lock(70941021)');
   for(const statement of schema.split(';').map(s=>s.trim()).filter(Boolean))await c.query(statement);
   const done=await c.query('SELECT version FROM migrations WHERE version=1');if(!done.rows.length){
   const initial=process.env.ADMIN_INITIAL_PASSWORD||(process.env.NODE_ENV==='production'? '':'1111');if(initial.length<4||initial.length>200)throw new Error('Cần ADMIN_INITIAL_PASSWORD từ 4 đến 200 ký tự ở lần khởi tạo đầu tiên.');
   for(const [table,rows] of [['products',products],['recipes',recipes],['guides',guides]] as const)for(const row of rows)await c.query(`INSERT INTO ${table}(id,data) VALUES($1,$2::jsonb) ON CONFLICT DO NOTHING`,[row.id,JSON.stringify(row)]);
   await c.query('INSERT INTO settings(id,data) VALUES(1,$1::jsonb) ON CONFLICT DO NOTHING',[JSON.stringify(settings)]);
   await c.query('INSERT INTO admins(id,password_hash) VALUES(1,$1) ON CONFLICT DO NOTHING',[passwordHash(initial)]);
   await c.query('INSERT INTO migrations(version) VALUES(1)');
   }
   const aligned=await c.query('SELECT version FROM migrations WHERE version=2');
   if(!aligned.rows.length){
     const legacy=await c.query("SELECT id FROM products WHERE data ? 'group' AND NOT (data ? 'f') LIMIT 1");
     if(legacy.rows.length){
       // Giữ bản sao danh mục cũ và mọi snapshot đơn trước khi thay dữ liệu tự đặt ở bản preview.
       const p=await c.query('SELECT data FROM products'),r=await c.query('SELECT data FROM recipes'),s=await c.query<{data:Record<string,any>}>('SELECT data FROM settings WHERE id=1');
       const old=s.rows[0].data;
       await c.query('INSERT INTO catalog_migration_backups(version,snapshot) VALUES(2,$1::jsonb)',[JSON.stringify({products:p.rows,recipes:r.rows,settings:old})]);
       await c.query('DELETE FROM recipes');await c.query('DELETE FROM products');
       for(const [table,rows] of [['products',products],['recipes',recipes]] as const)for(const row of rows)await c.query(`INSERT INTO ${table}(id,data) VALUES($1,$2::jsonb)`,[row.id,JSON.stringify(row)]);
       await c.query('UPDATE settings SET data=$1::jsonb WHERE id=1',[JSON.stringify({...settings,phone:old.phone||'',tagline:old.tagline||'',quoteMinutes:old.quoteMinutes||30,revision:Number(old.revision||1)+1})]);
     }
     await c.query('INSERT INTO migrations(version) VALUES(2)');
   }
   const commerce=await c.query('SELECT version FROM migrations WHERE version=3');
   if(!commerce.rows.length){
     const p=await c.query<{data:Record<string,any>}>('SELECT data FROM products'),r=await c.query<{data:Record<string,any>}>('SELECT data FROM recipes'),s=await c.query<{data:Record<string,any>}>('SELECT data FROM settings WHERE id=1');
     await c.query('INSERT INTO catalog_migration_backups(version,snapshot) VALUES(3,$1::jsonb) ON CONFLICT DO NOTHING',[JSON.stringify({products:p.rows.map(x=>x.data),recipes:r.rows.map(x=>x.data),settings:s.rows[0].data})]);
     const nextProducts=p.rows.map(x=>migrateProduct(x.data));
     for(const product of nextProducts)await c.query('UPDATE products SET data=$2::jsonb WHERE id=$1',[product.id,JSON.stringify(product)]);
     for(const recipe of r.rows.map(x=>migrateRecipe(x.data,nextProducts)))await c.query('UPDATE recipes SET data=$2::jsonb WHERE id=$1',[recipe.id,JSON.stringify(recipe)]);
     const nextSettings=migrateSettings(s.rows[0].data);nextSettings.revision++;
     await c.query('UPDATE settings SET data=$1::jsonb WHERE id=1',[JSON.stringify(nextSettings)]);
     await c.query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS pricing_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb");
     await c.query('INSERT INTO migrations(version) VALUES(3)');
   }
   const workflow=await c.query('SELECT version FROM migrations WHERE version=4');
   if(!workflow.rows.length){
     const p=await c.query('SELECT data FROM products'),r=await c.query('SELECT data FROM recipes'),s=await c.query<{data:Record<string,any>}>('SELECT data FROM settings WHERE id=1');
     await c.query('INSERT INTO catalog_migration_backups(version,snapshot) VALUES(4,$1::jsonb) ON CONFLICT DO NOTHING',[JSON.stringify({products:p.rows,recipes:r.rows,settings:s.rows[0].data})]);
     for(const statement of [
       "ALTER TABLE admin_audit ADD COLUMN IF NOT EXISTS entity_type text NOT NULL DEFAULT 'legacy'",
       "ALTER TABLE admin_audit ADD COLUMN IF NOT EXISTS entity_id text NOT NULL DEFAULT ''",
       "ALTER TABLE admin_audit ADD COLUMN IF NOT EXISTS entity_name text NOT NULL DEFAULT ''",
       "ALTER TABLE admin_audit ADD COLUMN IF NOT EXISTS operation text NOT NULL DEFAULT 'legacy'",
       "ALTER TABLE admin_audit ADD COLUMN IF NOT EXISTS actor text NOT NULL DEFAULT 'Admin'",
       "ALTER TABLE admin_audit ADD COLUMN IF NOT EXISTS changes jsonb NOT NULL DEFAULT '[]'::jsonb",
       'CREATE INDEX IF NOT EXISTS audit_entity_idx ON admin_audit(entity_type,id DESC)',
       'ALTER TABLE orders ADD COLUMN IF NOT EXISTS completed_at timestamptz',
       "ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','deposit','paid'))",
       "ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_note text NOT NULL DEFAULT ''"
     ])await c.query(statement);
     await c.query("UPDATE products SET data=jsonb_set(data,'{priceConfirmed}','true'::jsonb)");
     const old=s.rows[0].data;
     await c.query('UPDATE settings SET data=$1::jsonb WHERE id=1',[JSON.stringify({...old,laborConfirmed:true,paymentMethods:old.paymentMethods||['discuss','bank_transfer','cash_on_delivery'],paymentInstructions:old.paymentInstructions||'',revision:Number(old.revision||1)+1})]);
     await c.query("UPDATE orders SET completed_at=updated_at WHERE status='completed' AND completed_at IS NULL");
     await c.query('INSERT INTO migrations(version) VALUES(4)');
   }
   if(!(await c.query('SELECT version FROM migrations WHERE version=5')).rows.length){
     await c.query('CREATE TABLE IF NOT EXISTS internal_documents(name text PRIMARY KEY,data jsonb NOT NULL)');
     await c.query('CREATE TABLE IF NOT EXISTS internal_quotes(id text PRIMARY KEY,data jsonb NOT NULL)');
     await c.query('CREATE TABLE IF NOT EXISTS internal_imports(id text PRIMARY KEY,snapshot jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now())');
     await c.query('INSERT INTO migrations(version) VALUES(5)');
   }
   await unifyAdminData(c);
   if(!(await c.query('SELECT version FROM migrations WHERE version=7')).rows.length){
     await c.query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS request_kind text NOT NULL DEFAULT 'priced' CHECK(request_kind IN ('priced','consultation'))");
     await c.query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS brief jsonb NOT NULL DEFAULT '{}'::jsonb");
     await c.query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS proposal jsonb NOT NULL DEFAULT '{}'::jsonb");
     await c.query('CREATE TABLE IF NOT EXISTS customer_media(id text PRIMARY KEY,claim_hash text NOT NULL,content_type text NOT NULL,byte_size integer NOT NULL,order_id text REFERENCES orders(id),created_at timestamptz NOT NULL DEFAULT now())');
     await c.query('CREATE INDEX IF NOT EXISTS customer_media_order_idx ON customer_media(order_id)');
     await c.query('INSERT INTO migrations(version) VALUES(7)');
   }
   if(!(await c.query('SELECT version FROM migrations WHERE version=8')).rows.length){
     await c.query('CREATE TABLE IF NOT EXISTS catalog_media(id text PRIMARY KEY,content_type text NOT NULL,byte_size integer NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),last_reference_at timestamptz NOT NULL DEFAULT now())');
     await c.query('CREATE INDEX IF NOT EXISTS order_events_order_idx ON order_events(order_id,id)');
     await c.query('INSERT INTO migrations(version) VALUES(8)');
   }
   if(!(await c.query('SELECT version FROM migrations WHERE version=9')).rows.length){
     await c.query('CREATE TABLE IF NOT EXISTS catalog_imports(id text PRIMARY KEY,fingerprint text NOT NULL,result jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now())');
     await c.query('INSERT INTO migrations(version) VALUES(9)');
   }
   if(!(await c.query('SELECT version FROM migrations WHERE version=10')).rows.length){
     for(const statement of [
       'CREATE TABLE IF NOT EXISTS voucher_types(id text PRIMARY KEY,data jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now())',
       "CREATE TABLE IF NOT EXISTS voucher_registrations(id text PRIMARY KEY,code text UNIQUE NOT NULL,idempotency_key text UNIQUE NOT NULL,request_hash text NOT NULL,status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),customer_group text NOT NULL CHECK(customer_group IN ('individual','organization','partner')),name text NOT NULL,phone text NOT NULL,organization text NOT NULL DEFAULT '',email text NOT NULL DEFAULT '',desired_amount bigint,budget_label text NOT NULL DEFAULT '',note text NOT NULL DEFAULT '',source_channel text NOT NULL DEFAULT 'direct',source_voucher_type_id text NOT NULL DEFAULT '',issued_voucher_id text,admin_note text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now())",
       "CREATE TABLE IF NOT EXISTS vouchers_issued(id text PRIMARY KEY,code text UNIQUE NOT NULL,voucher_type_id text NOT NULL REFERENCES voucher_types(id),registration_id text REFERENCES voucher_registrations(id),status text NOT NULL DEFAULT 'unused' CHECK(status IN ('unused','used','revoked')),customer_group text NOT NULL CHECK(customer_group IN ('individual','organization','partner')),customer_name text NOT NULL,customer_phone text NOT NULL,customer_org text NOT NULL DEFAULT '',customer_email text NOT NULL DEFAULT '',desired_amount bigint,benefit_override text NOT NULL DEFAULT '',snapshot jsonb NOT NULL,admin_note text NOT NULL DEFAULT '',used_order_code text NOT NULL DEFAULT '',issued_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz,used_at timestamptz,updated_at timestamptz NOT NULL DEFAULT now())",
       'CREATE INDEX IF NOT EXISTS voucher_reg_status_idx ON voucher_registrations(status,created_at DESC)',
       'CREATE INDEX IF NOT EXISTS voucher_issued_created_idx ON vouchers_issued(issued_at DESC)',
       'CREATE INDEX IF NOT EXISTS voucher_issued_code_idx ON vouchers_issued(upper(code))'
     ])await c.query(statement);
     for(const vt of defaultVoucherTypes)await c.query('INSERT INTO voucher_types(id,data) VALUES($1,$2::jsonb) ON CONFLICT DO NOTHING',[vt.id,JSON.stringify(vt)]);
     await c.query('INSERT INTO migrations(version) VALUES(10)');
   }
   if(!(await c.query('SELECT version FROM migrations WHERE version=11')).rows.length){
     await c.query('ALTER TABLE voucher_registrations ADD COLUMN IF NOT EXISTS desired_min_amount bigint');
     await c.query('ALTER TABLE voucher_registrations ADD COLUMN IF NOT EXISTS desired_max_amount bigint');
     await c.query('INSERT INTO migrations(version) VALUES(11)');
   }
 });}catch(e){await db.close();throw e;}return db;
}
export function database(){if(!global.shopDatabase)global.shopDatabase=open().catch(e=>{global.shopDatabase=undefined;throw e;});return global.shopDatabase;}
export async function closeDatabase(){if(global.shopDatabase){await (await global.shopDatabase).close();global.shopDatabase=undefined;}}
export type {Connection};
