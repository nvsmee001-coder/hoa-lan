import {database} from './db';
import {amount,clean,fail} from './errors';
import {recordAudit} from './audit';
import {customerData} from './customer';
import {statuses,statusNames,orderTransitions,paymentStatuses,type Status} from './types';

const orderColumns='id,code,status,customer,snapshot,pricing_snapshot,confirmed_total,delivery_fee,staff_note,confirmation_note,payment_status,payment_note,completed_at,created_at,updated_at';
export async function adminOrder(id:string){const row=(await(await database()).query<Record<string,any>>('SELECT '+orderColumns+' FROM orders WHERE id=$1',[id])).rows[0];if(!row)fail('Không tìm thấy yêu cầu.',404);return row;}
type OrdersPage={items:Record<string,any>[];total:number;page:number;pageSize:number};
export function adminOrders():Promise<Record<string,any>[]>;
export function adminOrders(input:Record<string,unknown>):Promise<OrdersPage>;
export async function adminOrders(input?:Record<string,unknown>){
 const db=await database();if(!input)return(await db.query<Record<string,any>>('SELECT '+orderColumns+' FROM orders ORDER BY created_at DESC,id DESC LIMIT 500')).rows;
 const search=clean(input.search??'','Tìm kiếm',200,false),scope=String(input.scope||'open'),status=String(input.status||'');
 if(!['open','all','completed','cancelled'].includes(scope)||status&&!statuses.includes(status as Status))fail('Bộ lọc yêu cầu không hợp lệ.');
 const values:unknown[]=[],where:string[]=[];
 if(scope==='open')where.push("status NOT IN ('completed','cancelled')");else if(scope!=='all'){values.push(scope);where.push('status=$'+values.length);}
 if(status){values.push(status);where.push('status=$'+values.length);}
 if(search){values.push('%'+search.replace(/[!%_]/g,'!$&')+'%');where.push("(code||' '||id||' '||customer::text) ILIKE $"+values.length+" ESCAPE '!'");}
 const condition=where.length?' WHERE '+where.join(' AND '):'';
 return db.transaction(async c=>{
 const total=Number((await c.query<{total:number}>('SELECT count(*) AS total FROM orders'+condition,values)).rows[0].total);
 const requested=Number(input.page);if(!Number.isSafeInteger(requested)||requested<1)fail('Trang không hợp lệ.');
 const page=Math.min(requested,Math.max(1,Math.ceil(total/6)));
 const items=(await c.query<Record<string,any>>('SELECT '+orderColumns+' FROM orders'+condition+' ORDER BY created_at DESC,id DESC LIMIT 6 OFFSET $'+(values.length+1),[...values,(page-1)*6])).rows;
 return {items,total,page,pageSize:6};
 });
}

export async function updateOrder(id:string,input:Record<string,unknown>){
 return(await database()).transaction(async c=>{
  const found=await c.query<Record<string,any>>('SELECT id,code,status,customer,confirmed_total,delivery_fee,staff_note,confirmation_note,payment_status,payment_note,completed_at,updated_at FROM orders WHERE id=$1 FOR UPDATE',[id]);
  const old=found.rows[0];if(!old)fail('Không tìm thấy yêu cầu.',404);
  if(input.version!==new Date(old.updated_at).toISOString())fail('Yêu cầu vừa được chỉnh sửa. Tải lại trước khi lưu.',409);
  const status=(input.status??old.status) as Status;
  if(!statuses.includes(status))fail('Trạng thái không hợp lệ.');
  if(status!==old.status&&!orderTransitions[old.status as Status].includes(status))fail('Chuyển trạng thái chưa phù hợp với tiến trình xử lý.');
  const confirmed=input.confirmedTotal===undefined?old.confirmed_total==null?null:Number(old.confirmed_total):input.confirmedTotal===null?null:amount(input.confirmedTotal,'Giá đã chốt');
  const fee=input.deliveryFee===undefined?old.delivery_fee==null?null:Number(old.delivery_fee):input.deliveryFee===null?null:amount(input.deliveryFee,'Phí giao');
  const note=clean(input.staffNote??old.staff_note,'Ghi chú nội bộ',2000,false),confirmation=clean(input.confirmationNote??old.confirmation_note,'Ghi nhận khách đồng ý',1000,false),publicNote=clean(input.publicNote??'','Thông báo cho khách',1000,false);
  const paymentStatus=clean(input.paymentStatus??old.payment_status,'Trạng thái thanh toán',30),paymentNote=clean(input.paymentNote??old.payment_note,'Ghi chú thanh toán',1000,false);
  if(!Object.hasOwn(paymentStatuses,paymentStatus))fail('Trạng thái thanh toán không hợp lệ.');
  if(['confirmed','preparing','delivering','completed'].includes(status)&&(confirmed===null||fee===null||!confirmation))fail('Nhập giá chốt, phí giao (0 nếu miễn phí) và ghi nhận khách đồng ý trước khi chốt hoặc hoàn tất đơn.');
  if(input.customer!==undefined&&(!input.customer||typeof input.customer!=='object'||Array.isArray(input.customer)))fail('Thông tin khách không hợp lệ.');
  const customer=input.customer?customerData({...old.customer,...input.customer as Record<string,unknown>},false):old.customer;
  const updated=await c.query<Record<string,any>>('UPDATE orders SET status=$2,confirmed_total=$3,delivery_fee=$4,staff_note=$5,confirmation_note=$6,customer=$7::jsonb,payment_status=$8,payment_note=$9,completed_at=CASE WHEN $2=\'completed\' THEN COALESCE(completed_at,clock_timestamp()) ELSE completed_at END,updated_at=clock_timestamp() WHERE id=$1 RETURNING id,code,status,customer,confirmed_total,delivery_fee,staff_note,confirmation_note,payment_status,payment_note,completed_at,updated_at',[id,status,confirmed,fee,note,confirmation,JSON.stringify(customer),paymentStatus,paymentNote]);
  if(status!==old.status||publicNote)await c.query('INSERT INTO order_events(order_id,status,public_note) VALUES($1,$2,$3)',[id,status,publicNote||(status==='completed'?'Đơn đã hoàn tất. Cảm ơn bạn đã đặt chậu tại cửa hàng.':statusNames[status])]);
  await recordAudit(c,{entity:'order',id,name:old.code,operation:'update',action:status==='completed'&&old.status!=='completed'?'Hoàn tất đơn hàng':'Chỉnh sửa yêu cầu đặt chậu',before:old,after:{...updated.rows[0],...(publicNote?{publicNote}:{})}});
  return {ok:true};
 });
}
