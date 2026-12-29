import {createHash,randomBytes,timingSafeEqual,scryptSync} from 'node:crypto';
import {database,passwordHash} from './db';
import {internal,calculate,calculateForRecipe} from './shop-catalog';
import {fail,clean,amount} from './errors';
import {publicQuote} from './public-quote';
import {customerData} from './customer';
import {recordAudit} from './audit';
import {recoverVisuals} from './visual-snapshot';
import {safeBrief,validateProposal} from './request-brief';
import {normalizeWholesale,calculateWholesale} from './shared/pricing-tables.cjs';
import {statuses,type Status,type Choice,type PublicQuote,type LaborMode} from './types';
export {ShopError,clean,amount} from './errors';
export {adminOrder,adminOrders,updateOrder} from './order-management';
export {createConsultation} from './consultations';
export {auditHistory} from './audit';
export {internalGuides,saveInternalGuide,internalQuotes,deleteInternalQuote} from './internal-admin';
export {internal,calculate,validateCustomerPot,publicCatalog,adminCatalog,createQuote,saveCatalog,deleteCatalog} from './shop-catalog';
export {publicVoucherEvent,saveVoucherEventConfig,createVoucherRegistration,adminVoucherOverview,saveVoucherType,deleteVoucherType,issueVoucher,rejectVoucherRegistration,updateIssuedVoucher,lookupVouchers} from './vouchers';
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
export async function createOrder(input:Record<string,unknown>){
 const key=clean(input.idempotencyKey,'Mã gửi yêu cầu',100),quoteId=clean(input.quoteId,'Báo giá',100);
 const customer=customerData(input,true,input.deliveryLater===true);
 const fingerprint=hash(JSON.stringify({quoteId,customer}));const db=await database();
 return db.transaction(async c=>{
   if(process.env.DATABASE_URL)await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[key]);
   const previous=await c.query<{code:string;access_token:string;request_hash:string}>('SELECT code,access_token,request_hash FROM orders WHERE idempotency_key=$1',[key]);
   if(previous.rows.length){const p=previous.rows[0];if(p.request_hash!==fingerprint)fail('Mã gửi yêu cầu đã được dùng cho nội dung khác.',409);return {code:p.code,token:p.access_token};}
   const found=await c.query<{public_data:PublicQuote;private_data:{choices:Choice[];laborMode?:LaborMode;recipeId?:string;calculation?:Record<string,unknown>};expires_at:Date;revision:number}>('SELECT * FROM quotes WHERE id=$1',[quoteId]);const row=found.rows[0];if(!row||new Date(row.expires_at).getTime()<Date.now())fail('Giá dự kiến đã hết hạn. Hãy tính lại trước khi gửi.',409);
   await c.query('SELECT id FROM settings WHERE id=1 FOR SHARE');const d=await internal(c);if(row.revision!==d.settings.revision)fail('Bảng giá đã thay đổi. Hãy xem lại giá trước khi gửi yêu cầu.',409);const recalculated=row.private_data.recipeId?calculateForRecipe(row.private_data.choices,row.private_data.recipeId,d,true):calculate(row.private_data.choices,d.products,d.settings,row.private_data.laborMode||d.settings.defaultLaborMode,d.baseRules,true);if(recalculated.hasQuoteOnly)fail('Lựa chọn có hạng mục báo giá riêng. Hãy gửi yêu cầu tư vấn để cửa hàng báo giá đầy đủ.');if(recalculated.total!==row.public_data.total||(recalculated.totalMax??recalculated.total)!==(row.public_data.totalMax??row.public_data.total))fail('Giá dự kiến cần được tính lại.',409);
   const id=randomBytes(16).toString('hex'),token=randomBytes(32).toString('hex'),code='HL-'+new Date().toISOString().slice(0,10).replaceAll('-','')+'-'+id.slice(0,6).toUpperCase();
   await c.query('INSERT INTO orders(id,code,access_token,idempotency_key,request_hash,customer,snapshot,pricing_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::jsonb)',[id,code,token,key,fingerprint,JSON.stringify(customer),JSON.stringify(row.public_data),JSON.stringify(row.private_data.calculation||{})]);
   for(let i=0;i<row.public_data.items.length;i++)await c.query('INSERT INTO order_items(order_id,position,data) VALUES($1,$2,$3::jsonb)',[id,i,JSON.stringify(row.public_data.items[i])]);
   if(!(d.settings.paymentMethods||['discuss','bank_transfer','cash_on_delivery']).includes(customer.paymentMethod))fail('Cách thanh toán vừa thay đổi. Hãy tải lại danh mục và chọn lại.');
   await c.query('INSERT INTO order_events(order_id,status,public_note) VALUES($1,$2,$3)',[id,'new','Cửa hàng đã nhận yêu cầu và sẽ liên hệ xác nhận mẫu, giá và giao hàng.']);
   await recordAudit(c,{entity:'order',id,name:code,operation:'create',action:'Khách gửi yêu cầu đặt chậu',actor:'Khách hàng',after:{status:'new',customer,total:row.public_data.total}});
   return {code,token};
 });
}
export async function createWholesaleOrder(input:Record<string,unknown>){
 const key=clean(input.idempotencyKey,'Mã gửi yêu cầu',100);
 const mode=input.mode==='walkin'?'walkin':input.mode==='preorder'?'preorder':fail('Hình thức mua sỉ không hợp lệ.');
 const regularQty=amount(input.regularQty??0,'Số cành các màu (trừ vàng)',100000);
 const yellowQty=amount(input.yellowQty??0,'Số cành vàng',100000);
 const totalQty=regularQty+yellowQty;
 if(totalQty<1||totalQty>100000)fail('Nhập tổng số cành sỉ từ 1 đến 100.000.');
 const customer=customerData({...input,source:mode==='preorder'?'Đặt hoa sỉ · Đặt trước':'Đặt hoa sỉ · Tại cửa hàng'},true,input.deliveryLater!==false);
 const fingerprint=hash(JSON.stringify({mode,regularQty,yellowQty,customer}));const db=await database();
 return db.transaction(async c=>{
  if(process.env.DATABASE_URL)await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[key]);
  const previous=await c.query<{code:string;access_token:string;request_hash:string}>('SELECT code,access_token,request_hash FROM orders WHERE idempotency_key=$1',[key]);
  if(previous.rows.length){const p=previous.rows[0];if(p.request_hash!==fingerprint)fail('Mã gửi yêu cầu đã được dùng cho nội dung khác.',409);return {code:p.code,token:p.access_token};}
  await c.query('SELECT id FROM settings WHERE id=1 FOR SHARE');const d=await internal(c);
  const wholesale=normalizeWholesale(d.settings.wholesale);
  if(!wholesale.enabled)fail('Cửa hàng tạm ngừng nhận đặt hoa sỉ trực tuyến.',409);
  const calc=calculateWholesale({mode,regularQty,yellowQty},wholesale);
  if(mode==='preorder'&&wholesale.minPreorderQty!=null&&totalQty<wholesale.minPreorderQty)fail('Đơn sỉ đặt trước cần tối thiểu '+wholesale.minPreorderQty+' cành.');
  if(mode==='preorder'&&wholesale.minPreorderDays!=null&&customer.date){
   const todayStr=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   const diffDays=Math.round((Date.parse(customer.date+'T00:00:00Z')-Date.parse(todayStr+'T00:00:00Z'))/86400000);
   if(diffDays<wholesale.minPreorderDays)fail('Đơn sỉ đặt trước cần đặt trước tối thiểu '+wholesale.minPreorderDays+' ngày.');
  }
  const items=[];
  if(regularQty>0)items.push({productId:'wholesale-regular',name:mode==='preorder'?'Lan sỉ đặt trước · Các màu (trừ vàng)':'Lan sỉ tại cửa hàng · Các màu (trừ vàng)',quantity:regularQty,unit:'cành',group:'lan' as const,unitPrice:mode==='preorder'?calc.regularUnitPrice:calc.walkinMinPrice,unitPriceMin:mode==='preorder'?calc.regularUnitPrice:calc.walkinMinPrice,unitPriceMax:mode==='preorder'?calc.regularUnitPrice:calc.walkinMaxPrice,lineTotal:regularQty*(mode==='preorder'?calc.regularUnitPrice:calc.walkinMinPrice),lineTotalMin:regularQty*(mode==='preorder'?calc.regularUnitPrice:calc.walkinMinPrice),lineTotalMax:regularQty*(mode==='preorder'?calc.regularUnitPrice:calc.walkinMaxPrice),quoteOnly:false});
  if(yellowQty>0)items.push({productId:'wholesale-yellow',name:mode==='preorder'?'Lan sỉ đặt trước · Cành vàng (đã cộng phụ thu)':'Lan sỉ tại cửa hàng · Cành vàng',quantity:yellowQty,unit:'cành',group:'lan' as const,unitPrice:mode==='preorder'?calc.yellowUnitPrice:calc.walkinMinPrice,unitPriceMin:mode==='preorder'?calc.yellowUnitPrice:calc.walkinMinPrice,unitPriceMax:mode==='preorder'?calc.yellowUnitPrice:calc.walkinMaxPrice,lineTotal:yellowQty*(mode==='preorder'?calc.yellowUnitPrice:calc.walkinMinPrice),lineTotalMin:yellowQty*(mode==='preorder'?calc.yellowUnitPrice:calc.walkinMinPrice),lineTotalMax:yellowQty*(mode==='preorder'?calc.yellowUnitPrice:calc.walkinMaxPrice),quoteOnly:false});
  const id=randomBytes(16).toString('hex'),token=randomBytes(32).toString('hex'),code='HL-'+new Date().toISOString().slice(0,10).replaceAll('-','')+'-'+id.slice(0,6).toUpperCase();
  const snapshot={id,currency:'VND' as const,orderType:'wholesale' as const,total:calc.totalMin,totalMin:calc.totalMin,totalMax:calc.totalMax,hasQuoteOnly:false,revision:d.settings.revision,items,wholesale:{mode:calc.mode,regularQty:calc.regularQty,yellowQty:calc.yellowQty,totalQty:calc.totalQty,regularUnitPrice:calc.regularUnitPrice,yellowUnitPrice:calc.yellowUnitPrice,walkinMinPrice:calc.walkinMinPrice,walkinMaxPrice:calc.walkinMaxPrice,depositPercent:calc.depositPercent,depositMin:calc.depositMin,depositMax:calc.depositMax,minPreorderDays:calc.minPreorderDays,minPreorderQty:calc.minPreorderQty}};
  await c.query('INSERT INTO orders(id,code,access_token,idempotency_key,request_hash,customer,snapshot,pricing_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::jsonb)',[id,code,token,key,fingerprint,JSON.stringify(customer),JSON.stringify(snapshot),JSON.stringify({orderType:'wholesale',wholesale:calc})]);
  for(let i=0;i<items.length;i++)await c.query('INSERT INTO order_items(order_id,position,data) VALUES($1,$2,$3::jsonb)',[id,i,JSON.stringify(items[i])]);
  await c.query('INSERT INTO order_events(order_id,status,public_note) VALUES($1,$2,$3)',[id,'new','Cửa hàng đã nhận yêu cầu đặt hoa sỉ và sẽ liên hệ xác nhận số lượng, màu hoa, đặt cọc và thời gian giao.']);
  await recordAudit(c,{entity:'order',id,name:code,operation:'create',action:'Khách gửi yêu cầu đặt hoa sỉ',actor:'Khách hàng',after:{status:'new',customer,totalMin:calc.totalMin,totalMax:calc.totalMax,totalQty}});
  return {code,token};
 });
}
export async function publicOrder(token:string){if(!/^[a-f0-9]{64}$/.test(token))return null;const db=await database(),r=await db.query<Record<string,any>>('SELECT id,code,status,snapshot,pricing_snapshot,confirmed_total,delivery_fee,completed_at,payment_status,created_at,updated_at,request_kind,brief,proposal FROM orders WHERE access_token=$1',[token]);const o=r.rows[0];if(!o)return null;const events=await db.query('SELECT status,public_note,created_at FROM order_events WHERE order_id=$1 ORDER BY id',[o.id]);const s=(await db.query<{data:Record<string,any>}>('SELECT data FROM settings WHERE id=1')).rows[0].data;return {code:o.code,status:o.status,kind:o.request_kind,brief:safeBrief(o.brief),proposal:validateProposal(o.proposal||{}),contact:{phone:s.phone||'',zaloPhone:s.zaloPhone||'',contactHours:s.contactHours||''},quote:publicQuote(recoverVisuals(o.snapshot,o.pricing_snapshot)),confirmedTotal:o.confirmed_total==null?null:Number(o.confirmed_total),deliveryFee:o.delivery_fee==null?null:Number(o.delivery_fee),createdAt:o.created_at,completedAt:o.completed_at,paymentStatus:o.payment_status,events:events.rows};}
export async function login(password:string){const db=await database(),r=await db.query<{password_hash:string}>('SELECT password_hash FROM admins WHERE id=1');const [salt,encoded]=r.rows[0].password_hash.split(':');if(typeof password!=='string'||password.length>200||!timingSafeEqual(scryptSync(password,salt,64),Buffer.from(encoded,'hex')))fail('Mật khẩu chưa đúng.',401);const token=randomBytes(32).toString('hex');await db.query('DELETE FROM sessions WHERE expires_at<now()');await db.query('INSERT INTO sessions(token_hash,expires_at) VALUES($1,$2)',[hash(token),new Date(Date.now()+12*3600000).toISOString()]);return token;}
export async function authenticated(token?:string){if(!token||!/^[a-f0-9]{64}$/.test(token))return false;return !!(await (await database()).query('SELECT token_hash FROM sessions WHERE token_hash=$1 AND expires_at>now()',[hash(token)])).rows.length;}
export async function logout(token:string){await (await database()).query('DELETE FROM sessions WHERE token_hash=$1',[hash(token)]);}
export async function changePassword(current:string,next:string,token:string){await login(current).then(logout);if(typeof next!=='string'||next.length<4||next.length>200)fail('Mật khẩu mới cần từ 4 đến 200 ký tự.');await (await database()).transaction(async c=>{await c.query('UPDATE admins SET password_hash=$1 WHERE id=1',[passwordHash(next)]);await recordAudit(c,{entity:'account',id:'1',name:'Admin',operation:'password',action:'Đổi mật khẩu admin'});await c.query('DELETE FROM sessions WHERE token_hash<>$1',[hash(token)]);});}
