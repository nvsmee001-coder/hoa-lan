import {createHash,randomBytes} from 'node:crypto';
import {database} from './db';
import {clean,fail} from './errors';
import {customerData} from './customer';
import {internal,calculate} from './shop-catalog';
import {recordAudit} from './audit';
import {validateBrief,safeBrief} from './request-brief';
import {recipeVisual} from './visual-snapshot';
import {attachCustomerImages} from './customer-media';
import type {Choice} from './types';

export async function createConsultation(input:Record<string,unknown>){
 const key=clean(input.idempotencyKey,'Mã gửi yêu cầu',100),customer=customerData({...input,source:'Tư vấn theo ý tưởng / đồ có sẵn'},true,true),brief=validateBrief(input.brief),items=input.items??[];
 if(!Array.isArray(items)||items.length>800)fail('Thành phần đính kèm không hợp lệ.');
 if(!brief.notes&&!brief.photos.length&&!brief.links.length&&!brief.owned.length&&!brief.sourceId&&!items.length)fail('Hãy gửi ảnh, mô tả ý tưởng, đồ có sẵn hoặc thành phần bạn đang chọn.');
 const fingerprint=createHash('sha256').update(JSON.stringify({customer,brief,items})).digest('hex');
 return(await database()).transaction(async c=>{
  if(process.env.DATABASE_URL)await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[key]);
  const previous=(await c.query<{code:string;access_token:string;request_hash:string}>('SELECT code,access_token,request_hash FROM orders WHERE idempotency_key=$1',[key])).rows[0];
  if(previous){if(previous.request_hash!==fingerprint)fail('Mã gửi yêu cầu đã được dùng cho nội dung khác.',409);return {code:previous.code,token:previous.access_token};}
  await c.query('SELECT id FROM settings WHERE id=1 FOR SHARE');const d=await internal(c);
  if(brief.sourceId){const recipe=d.recipes.find(r=>r.id===brief.sourceId&&r.published);if(!recipe)fail('Mẫu tham khảo đã thay đổi. Bỏ mẫu đính kèm hoặc chọn lại.',409);brief.sourceName=recipe.name;}
  const selected=items as Choice[];
  if(brief.owned.some(o=>o.group==='chau')&&selected.some(i=>d.products.find(p=>p.id===i?.productId)?.f==='chau'))fail('Chọn chậu của cửa hàng hoặc chậu bạn có sẵn, mỗi yêu cầu dùng một chậu.');
  // Component prices are indicative only. Never apply a bundle discount or invent a zero total for a consultation.
  const preview=selected.length?calculate(selected,d.products,d.settings,d.settings.defaultLaborMode,d.baseRules):null;
  const id=randomBytes(16).toString('hex'),token=randomBytes(32).toString('hex'),code='HL-'+new Date().toISOString().slice(0,10).replaceAll('-','')+'-'+id.slice(0,6).toUpperCase();
  const snapshot={id,currency:'VND',total:null,revision:d.settings.revision,items:preview?.items||[],...(brief.sourceId?{recipe:recipeVisual(d.recipes.find(r=>r.id===brief.sourceId),selected,d.products)}:{})};
  const storedBrief=safeBrief(brief);
  await c.query("INSERT INTO orders(id,code,access_token,idempotency_key,request_hash,customer,snapshot,pricing_snapshot,request_kind,brief) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::jsonb,'consultation',$9::jsonb)",[id,code,token,key,fingerprint,JSON.stringify(customer),JSON.stringify(snapshot),JSON.stringify({selectedChoices:preview?.choices||[],componentEstimate:preview?.calculation||null}),JSON.stringify(storedBrief)]);
  await attachCustomerImages(c,brief.photos,id);
  for(let i=0;i<snapshot.items.length;i++)await c.query('INSERT INTO order_items(order_id,position,data) VALUES($1,$2,$3::jsonb)',[id,i,JSON.stringify(snapshot.items[i])]);
  await c.query("INSERT INTO order_events(order_id,status,public_note) VALUES($1,'new',$2)",[id,'Cửa hàng đã nhận ý tưởng. Nhân viên sẽ trao đổi, kiểm tra đồ có sẵn và báo giá trước khi thực hiện.']);
  await recordAudit(c,{entity:'order',id,name:code,operation:'create',action:'Khách gửi yêu cầu tư vấn',actor:'Khách hàng',after:{status:'new',request_kind:'consultation',customer,brief:storedBrief,total:null}});
  return {code,token};
 });
}
