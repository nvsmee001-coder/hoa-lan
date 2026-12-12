import {database} from './db';
import {clean,fail,imageUrl} from './errors';
import {recordAudit} from './audit';
import {guideCategories} from './types';
export async function internalGuides(){const row=(await(await database()).query<{data:any}>("SELECT data FROM internal_documents WHERE name='guides.json'")).rows[0];return row?.data||{revision:1,updatedAt:0,items:[]};}
function guide(input:any){
 if(!input||typeof input!=='object'||Array.isArray(input))fail('Dữ liệu bài hướng dẫn không hợp lệ.');
 const id=clean(input.id,'Mã hướng dẫn',80);if(!/^[\w-]+$/.test(id)||!Object.hasOwn(guideCategories,input.category)||!['draft','published'].includes(input.status))fail('Mã/nhóm/trạng thái hướng dẫn không hợp lệ.');
 if(!Array.isArray(input.sources))fail('Nguồn tham khảo không hợp lệ.');
 const sources=input.sources.map((s:unknown)=>{const text=clean(s,'Nguồn tham khảo',2000,false);if(!text)return '';let url;try{url=new URL(text);}catch{fail('Nguồn tham khảo cần là link HTTP/HTTPS.');}if(!['http:','https:'].includes(url.protocol)||url.username||url.password)fail('Nguồn tham khảo không hợp lệ.');return url.href;}).filter(Boolean);
 if(sources.length>8)fail('Tối đa 8 nguồn tham khảo.');
 return {id,title:clean(input.title,'Tiêu đề',150),summary:clean(input.summary??'','Tóm tắt',400,false),body:clean(input.body,'Nội dung',12000),category:input.category,status:input.status,img:imageUrl(input.img),sources,updatedAt:Date.now()};
}
export async function saveInternalGuide(input:Record<string,any>,remove=false){return(await database()).transaction(async c=>{
 // Lock the settings row only for consistent lock ordering with migrations/catalog writes.
 await c.query('SELECT id FROM settings WHERE id=1 FOR UPDATE');
 const old=(await c.query<{data:any}>("SELECT data FROM internal_documents WHERE name='guides.json' FOR UPDATE")).rows[0]?.data||{revision:1,updatedAt:0,items:[]};
 if(input.revision!==old.revision)fail('Cẩm nang đã được sửa ở cửa sổ khác. Tải lại trước khi lưu.',409);
 const value=remove?null:guide(input.value),id=remove?clean(input.id,'Mã hướng dẫn',80):value!.id,previous=old.items.find((g:any)=>g.id===id);
 if(remove&&!previous)fail('Không tìm thấy bài cần xóa.',404);
 const items=old.items.filter((g:any)=>g.id!==id);if(value)items.push(value);if(items.length>500)fail('Cẩm nang nhận tối đa 500 bài.');
 const next={...old,revision:old.revision+1,updatedAt:Date.now(),items};
 await c.query("INSERT INTO internal_documents(name,data) VALUES('guides.json',$1::jsonb) ON CONFLICT(name) DO UPDATE SET data=EXCLUDED.data",[JSON.stringify(next)]);
 await recordAudit(c,{entity:'internal_content',id,name:value?.title||previous.title,operation:remove?'delete':previous?'update':'create',action:remove?'Xóa bài cẩm nang sale':previous?'Sửa cẩm nang sale':'Thêm cẩm nang sale',before:previous,after:value||undefined});return next;
});}
export async function internalQuotes(input:Record<string,unknown>){
 const page=Math.max(1,Math.trunc(Number(input.page)||1)),search=clean(input.search??'','Tìm báo giá',200,false),db=await database();
 const pattern='%'+search.replace(/[\\%_]/g,'\\$&')+'%',where=search?" WHERE (data->>'code' ILIKE $1 OR data->>'customer' ILIKE $1 OR data->>'name' ILIKE $1)":'',params=search?[pattern]:[];
 const total=Number((await db.query<{count:string}>('SELECT count(*)::text AS count FROM internal_quotes'+where,params)).rows[0].count),actual=Math.min(page,Math.max(1,Math.ceil(total/6)));
 const rows=await db.query<{data:any}>('SELECT data FROM internal_quotes'+where+" ORDER BY (data->>'ts')::bigint DESC,id DESC LIMIT 6 OFFSET $"+(params.length+1),[...params,(actual-1)*6]);return {items:rows.rows.map(r=>r.data),total,page:actual,pageSize:6};
}
export async function deleteInternalQuote(id:string){return(await database()).transaction(async c=>{
 if(!/^[a-f0-9]{20}$/.test(id))fail('Mã báo giá không hợp lệ.');
 const previous=(await c.query<{data:any}>('DELETE FROM internal_quotes WHERE id=$1 RETURNING data',[id])).rows[0]?.data;if(!previous)fail('Không tìm thấy báo giá.',404);
 await recordAudit(c,{entity:'internal_quote',id,name:previous.code,operation:'delete',action:'Xóa báo giá nội bộ từ admin chung',before:previous});return {ok:true};
});}
