import {database,type Connection} from './db';
import {clean,fail} from './errors';

export type AuditChange={field:string;before:unknown;after:unknown};
type AuditRecord={id:number;action:string;entity_type:string;entity_id:string;entity_name:string;operation:string;changes:AuditChange[];actor:string;created_at:string};
const ignored=new Set(['revision','updatedAt','sharedUpdatedAt','updated_at','created_at','priceConfirmed','laborConfirmed','reviewed','legacyItems','legacyPricing','password_hash','access_token','idempotency_key','request_hash']);
function diff(before:Record<string,any>,after:Record<string,any>,prefix=''):AuditChange[]{
 const result:AuditChange[]=[];
 for(const field of new Set([...Object.keys(before),...Object.keys(after)])){
  if(ignored.has(field))continue;
  const a=before[field]??null,b=after[field]??null,key=prefix+field;
  if(JSON.stringify(a)===JSON.stringify(b))continue;
  if(a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b))result.push(...diff(a,b,key+'.'));
  else result.push({field:key,before:a,after:b});
 }
 return result;
}
export async function recordAudit(c:Connection,entry:{entity:'product'|'recipe'|'settings'|'order'|'voucher_type'|'voucher_registration'|'voucher_issued'|'account'|'internal_content'|'internal_quote';id:string;name:string;operation:'create'|'update'|'delete'|'password';action:string;actor?:string;before?:Record<string,any>;after?:Record<string,any>}){
 const changes=diff(entry.before||{},entry.after||{});
 if(entry.operation==='update'&&!changes.length)return;
 await c.query('INSERT INTO admin_audit(action,entity_type,entity_id,entity_name,operation,changes,actor) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)',[entry.action,entry.entity,entry.id,entry.name,entry.operation,JSON.stringify(changes),entry.actor||'Admin']);
}
export async function auditHistory(input:{page?:unknown;entity?:unknown;operation?:unknown;search?:unknown}){
 const requested=Math.max(1,Math.min(1000000,Math.trunc(Number(input.page)||1))),size=20;
 const entity=clean(input.entity||'','Nhóm lịch sử',30,false),operation=clean(input.operation||'','Thao tác',30,false),search=clean(input.search||'','Tìm lịch sử',200,false);
 if(entity&&!['product','recipe','settings','order','voucher_type','voucher_registration','voucher_issued','account','legacy','internal_quote','internal_content'].includes(entity))fail('Nhóm lịch sử không hợp lệ.');
 if(operation&&!['create','update','delete','password','legacy'].includes(operation))fail('Thao tác lịch sử không hợp lệ.');
 const params:unknown[]=[],where:string[]=[];
 for(const [column,value]of [['entity_type',entity],['operation',operation]])if(value){params.push(value);where.push(column+'=$'+params.length);}
 if(search){params.push('%'+search.replace(/[\\%_]/g,'\\$&')+'%');where.push('(entity_name ILIKE $'+params.length+' OR entity_id ILIKE $'+params.length+' OR action ILIKE $'+params.length+')');}
 const clause=where.length?' WHERE '+where.join(' AND '):'',db=await database();
 const count=await db.query<{count:string}>('SELECT count(*)::text AS count FROM admin_audit'+clause,params),total=Number(count.rows[0].count),page=Math.min(requested,Math.max(1,Math.ceil(total/size)));
 const rows=await db.query<AuditRecord>('SELECT id,action,entity_type,entity_id,entity_name,operation,changes,actor,created_at FROM admin_audit'+clause+' ORDER BY id DESC LIMIT $'+(params.length+1)+' OFFSET $'+(params.length+2),[...params,size,(page-1)*size]);
 return {items:rows.rows,total,page,pageSize:size};
}
