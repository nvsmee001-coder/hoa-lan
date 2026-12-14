import {createHash,randomBytes} from 'node:crypto';
import {database} from './db';
import {internal} from './shop-catalog';
import {clean,fail,imageUrl} from './errors';
import {referenceCatalogImage} from './catalog-media';
import {recordAudit} from './audit';
import {groups,type Product,type Recipe} from './types';

export async function importCatalogImages(input:Record<string,any>){
 const key=clean(input.requestId,'Mã nạp ảnh',100),kind=input.kind;
 if(!/^[\w-]{8,100}$/.test(key)||!['product','recipe'].includes(kind))fail('Loại danh mục hoặc mã nạp ảnh không hợp lệ.');
 const group=input.group;if(kind==='product'&&(!groups.includes(group)||group==='tt'))fail('Chọn nhóm thành phần trước khi nạp ảnh.');
 if(!Array.isArray(input.images)||!input.images.length||input.images.length>50)fail('Mỗi đợt nạp từ 1 đến 50 ảnh.');
 const images=input.images.map((item:any)=>{const image=imageUrl(item?.image);if(!image)fail('Cần có ảnh hoặc link ảnh.');return {image,sourceLabel:clean(item?.sourceLabel??'','Tên nguồn ảnh',200,false)};});
 const fingerprint=createHash('sha256').update(JSON.stringify({kind,group:kind==='product'?group:null,images})).digest('hex');
 return (await database()).transaction(async c=>{
  // Serializes catalog additions and makes retry after a lost response safe.
  await c.query('SELECT id FROM settings WHERE id=1 FOR UPDATE');
  const previous=(await c.query<{fingerprint:string;result:any}>('SELECT fingerprint,result FROM catalog_imports WHERE id=$1',[key])).rows[0];
  if(previous){if(previous.fingerprint!==fingerprint)fail('Mã nạp ảnh đã dùng cho nội dung khác.',409);return previous.result;}
  const d=await internal(c),ids:string[]=[];
  for(const source of images){
   await referenceCatalogImage(c,source.image);
   const id=(kind==='product'?'p_':'m_')+randomBytes(16).toString('hex');ids.push(id);
   const value:Product|Recipe=kind==='product'?{id,f:group,name:'',price:null,unit:group==='lan'?'cành':['chau','base'].includes(group)?'cái':'',img:source.image,sourceLabel:source.sourceLabel,description:'',color:'',size:'',active:true,priceConfirmed:true,...(group==='decor'?{decorKind:'other' as const}:{})}:{id,name:'',sourceLabel:source.sourceLabel,subtitle:'',occasion:'',space:'',colors:'',image:source.image,published:true,staffPublished:true,featured:false,reviewed:false,laborMode:d.settings.defaultLaborMode,items:[],salePrice:null};
   await c.query('INSERT INTO '+(kind==='product'?'products':'recipes')+'(id,data) VALUES($1,$2::jsonb)',[id,JSON.stringify(value)]);
   await recordAudit(c,{entity:kind,id,name:source.sourceLabel||id,operation:'create',action:'Nạp ảnh tạo '+(kind==='product'?'thành phần':'mẫu chậu')+' chưa đủ thông tin',after:value});
  }
  await c.query("UPDATE settings SET data=jsonb_set(jsonb_set(data,'{revision}',to_jsonb($1::integer)),'{sharedUpdatedAt}',to_jsonb($2::bigint)) WHERE id=1",[d.settings.revision+1,Date.now()]);
  const result={ids,kind};await c.query('INSERT INTO catalog_imports(id,fingerprint,result) VALUES($1,$2,$3::jsonb)',[key,fingerprint,JSON.stringify(result)]);return result;
 });
}
