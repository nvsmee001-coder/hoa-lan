import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {mkdir,writeFile,readFile,unlink} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {database,type Connection} from './db';
import {fail} from './errors';
import type {DraftPhoto} from './types';

export const maxImageBytes=800000;
export function mediaDirectory(){return path.resolve(/* turbopackIgnore: true */ process.env.SHOP_MEDIA_DIR||path.join(os.homedir(),'.local/share/hoa-lan-shop/media'));}
const hash=(text:string)=>createHash('sha256').update(text).digest('hex');
export function imageType(bytes:Uint8Array){if(bytes.length>=12&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return 'image/jpeg';if(bytes.length>=24&&Buffer.from(bytes.slice(0,8)).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';if(bytes.length>=16&&Buffer.from(bytes.slice(0,4)).toString()==='RIFF'&&Buffer.from(bytes.slice(8,12)).toString()==='WEBP')return 'image/webp';fail('Chỉ nhận ảnh JPEG, PNG hoặc WebP.');}
export async function storeCustomerImage(bytes:Uint8Array){
 if(bytes.length<24||bytes.length>maxImageBytes)fail('Ảnh sau tối ưu cần nhỏ hơn 800 KB.',413);const contentType=imageType(bytes),id=randomBytes(32).toString('hex'),claim=randomBytes(32).toString('hex'),dir=mediaDirectory();await mkdir(dir,{recursive:true,mode:0o700});
 let written=false;
 try{await(await database()).transaction(async c=>{
  if(process.env.DATABASE_URL)await c.query('SELECT pg_advisory_xact_lock(70941022)');
  const limit=Number(process.env.SHOP_MEDIA_LIMIT_MB||1024);if(!Number.isSafeInteger(limit)||limit<1||limit>102400)throw new Error('SHOP_MEDIA_LIMIT_MB cần từ 1 đến 102400.');
  const used=Number((await c.query<{used:string}>('SELECT COALESCE(sum(byte_size),0)::text AS used FROM customer_media')).rows[0].used);
  if(used+bytes.length>limit*1024*1024)fail('Cửa hàng tạm chưa nhận thêm ảnh. Bạn có thể gửi link tham khảo hoặc liên hệ trực tiếp.',503);
  await writeFile(path.join(dir,id),bytes,{flag:'wx',mode:0o600});written=true;
  await c.query('INSERT INTO customer_media(id,claim_hash,content_type,byte_size) VALUES($1,$2,$3,$4)',[id,hash(claim),contentType,bytes.length]);
 });}catch(e){if(written)await unlink(path.join(dir,id)).catch(()=>{});throw e;}
 return {id,claim};
}
export async function readCustomerImage(id:string){if(!/^[a-f0-9]{64}$/.test(id))fail('Không tìm thấy ảnh.',404);const row=(await(await database()).query<{content_type:string;order_id:string|null;created_at:Date}>('SELECT content_type,order_id,created_at FROM customer_media WHERE id=$1',[id])).rows[0];if(!row||!row.order_id&&Date.now()-new Date(row.created_at).getTime()>48*3600000)fail('Ảnh chưa gửi đã hết hạn. Hãy thêm lại ảnh.',404);try{return {bytes:await readFile(path.join(mediaDirectory(),id)),contentType:row.content_type};}catch{fail('Không tìm thấy ảnh. Hãy liên hệ cửa hàng để gửi lại.',404);}}
export async function attachCustomerImages(c:Connection,photos:DraftPhoto[],orderId:string){for(const photo of photos){const row=(await c.query<{claim_hash:string;order_id:string|null;created_at:Date}>('SELECT claim_hash,order_id,created_at FROM customer_media WHERE id=$1 FOR UPDATE',[photo.id])).rows[0];if(!row||row.order_id||Date.now()-new Date(row.created_at).getTime()>48*3600000||!timingSafeEqual(Buffer.from(row.claim_hash,'hex'),Buffer.from(hash(photo.claim),'hex')))fail('Ảnh đã hết hạn, đã gửi hoặc không thuộc bản nháp này. Hãy thêm lại ảnh.');await c.query('UPDATE customer_media SET order_id=$2 WHERE id=$1',[photo.id,orderId]);}}
let lastCleanup=0;
export async function cleanupUnsentImages(){if(Date.now()-lastCleanup<3600000)return;lastCleanup=Date.now();const deleted=await(await database()).query<{id:string}>("DELETE FROM customer_media WHERE id IN (SELECT id FROM customer_media WHERE order_id IS NULL AND created_at < now()-interval '48 hours' LIMIT 50) AND order_id IS NULL RETURNING id");for(const row of deleted.rows)if(/^[a-f0-9]{64}$/.test(row.id))await unlink(path.join(mediaDirectory(),row.id)).catch(()=>{});}
