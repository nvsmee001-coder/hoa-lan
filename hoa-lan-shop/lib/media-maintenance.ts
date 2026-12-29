import {unlink} from 'node:fs/promises';
import path from 'node:path';
import {database} from './db';
import {mediaDirectory} from './customer-media';
import {removeCatalogFile} from './catalog-media';
declare global {var orchidMediaTimer:ReturnType<typeof setTimeout>|undefined;var orchidMediaCleanup:Promise<{customer:number;catalog:number}>|undefined;}
async function cleanup(){
 const db=await database();
 return db.transaction(async c=>{
  if(process.env.DATABASE_URL)await c.query('SELECT pg_advisory_xact_lock(70941022)');
  // Recover references from both live catalog and immutable order/quote snapshots.
  const references=await c.query<{id:string}>(`SELECT DISTINCT matched[1] AS id FROM (
   SELECT regexp_matches(data::text,'/api/catalog-media/([a-f0-9]{64})','g') AS matched FROM products WHERE NOT(data ? 'deletedAt')
   UNION ALL SELECT regexp_matches(data::text,'/api/catalog-media/([a-f0-9]{64})','g') FROM recipes WHERE NOT(data ? 'deletedAt')
   UNION ALL SELECT regexp_matches(data::text,'/api/catalog-media/([a-f0-9]{64})','g') FROM settings
   UNION ALL SELECT regexp_matches(data::text,'/api/catalog-media/([a-f0-9]{64})','g') FROM internal_documents
   UNION ALL SELECT regexp_matches(data::text,'/api/catalog-media/([a-f0-9]{64})','g') FROM internal_quotes
   UNION ALL SELECT regexp_matches(snapshot::text||pricing_snapshot::text,'/api/catalog-media/([a-f0-9]{64})','g') FROM orders
  ) refs`);
  const keep=references.rows.map(r=>r.id);
  if(keep.length)await c.query('UPDATE catalog_media SET last_reference_at=now() WHERE id=ANY($1::text[])',[keep]);
  const stale=(await c.query<{id:string}>("SELECT id FROM catalog_media WHERE last_reference_at < now()-interval '30 days' AND NOT(id=ANY($1::text[])) LIMIT 500 FOR UPDATE",[keep])).rows;
  const customer=(await c.query<{id:string}>(`SELECT m.id FROM customer_media m LEFT JOIN orders o ON m.order_id=o.id
   WHERE (m.order_id IS NULL AND m.created_at < now()-interval '24 hours')
   OR (o.status='completed' AND COALESCE(o.completed_at,o.updated_at)<now()-interval '90 days')
   OR (o.status='cancelled' AND o.updated_at<now()-interval '30 days') LIMIT 500 FOR UPDATE OF m`)).rows;
  // Remove files before metadata; a filesystem failure leaves the row for the next run.
  let removedCustomer=0,removedCatalog=0;
  for(const row of customer){if(!/^[a-f0-9]{64}$/.test(row.id))continue;try{await unlink(path.join(mediaDirectory(),row.id));}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')continue;}await c.query('DELETE FROM customer_media WHERE id=$1',[row.id]);removedCustomer++;}
  for(const row of stale){try{await removeCatalogFile(row.id);}catch{continue;}await c.query('DELETE FROM catalog_media WHERE id=$1',[row.id]);removedCatalog++;}
  return {customer:removedCustomer,catalog:removedCatalog};
 });
}
export function cleanupMedia(){if(!global.orchidMediaCleanup)global.orchidMediaCleanup=cleanup().finally(()=>{global.orchidMediaCleanup=undefined;});return global.orchidMediaCleanup;}
export function scheduleMediaMaintenance(){if(process.env.NODE_ENV!=='production'||process.env.DISABLE_MEDIA_MAINTENANCE==='1'||global.orchidMediaTimer)return;const run=async()=>{try{await cleanupMedia();}catch{console.error('Chưa dọn được ảnh hết hạn; sẽ thử lại ở lượt định kỳ sau.');}global.orchidMediaTimer=setTimeout(run,24*3600000);global.orchidMediaTimer.unref();};global.orchidMediaTimer=setTimeout(run,60000);global.orchidMediaTimer.unref();}
