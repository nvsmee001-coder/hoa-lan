import {randomBytes} from 'node:crypto';
import {mkdir,writeFile,readFile,unlink} from 'node:fs/promises';
import path from 'node:path';
import {database,type Connection} from './db';
import {mediaDirectory,imageType} from './customer-media';
import {assertMediaSpace} from './media-policy';
import {fail} from './errors';
export const maxCatalogImageBytes=400000;
const directory=()=>path.join(mediaDirectory(),'catalog');
export async function storeCatalogImage(bytes:Uint8Array){if(bytes.length<24||bytes.length>maxCatalogImageBytes)fail('Ảnh danh mục sau tối ưu cần nhỏ hơn 400 KB.',413);const contentType=imageType(bytes),id=randomBytes(32).toString('hex');await mkdir(directory(),{recursive:true,mode:0o700});let written=false;try{await(await database()).transaction(async c=>{if(process.env.DATABASE_URL)await c.query('SELECT pg_advisory_xact_lock(70941022)');await assertMediaSpace(c,'catalog',bytes.length);await writeFile(path.join(directory(),id),bytes,{flag:'wx',mode:0o600});written=true;await c.query('INSERT INTO catalog_media(id,content_type,byte_size) VALUES($1,$2,$3)',[id,contentType,bytes.length]);});}catch(e){if(written)await unlink(path.join(directory(),id)).catch(()=>{});throw e;}return {id,url:'/api/catalog-media/'+id};}
export async function readCatalogImage(id:string){if(!/^[a-f0-9]{64}$/.test(id))fail('Không tìm thấy ảnh.',404);const row=(await(await database()).query<{content_type:string}>('SELECT content_type FROM catalog_media WHERE id=$1',[id])).rows[0];if(!row)fail('Không tìm thấy ảnh.',404);try{return {bytes:await readFile(path.join(directory(),id)),contentType:row.content_type};}catch{fail('Không tải được ảnh danh mục.',404);}}
export async function referenceCatalogImage(c:Connection,url:string){const match=url.match(/^\/api\/catalog-media\/([a-f0-9]{64})$/);if(!match)return;const result=await c.query('UPDATE catalog_media SET last_reference_at=now() WHERE id=$1 RETURNING id',[match[1]]);if(!result.rows.length)fail('Ảnh tải lên đã hết hạn hoặc không còn được lưu. Hãy chọn lại ảnh.');}
export async function removeCatalogFile(id:string){if(/^[a-f0-9]{64}$/.test(id))try{await unlink(path.join(directory(),id));}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}}
