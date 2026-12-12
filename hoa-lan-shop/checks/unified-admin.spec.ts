import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';import os from 'node:os';
import {database,closeDatabase} from '../lib/db';
import * as shop from '../lib/shop';
import {unifyAdminData} from '../lib/shared/admin-migration.cjs';
import {priceRecipe} from '../lib/recipe-pricing';
const Pricing=require('../../pricing');
const legacyStore=require('../../postgres-store');
const templates=require('../../templates.seed.json');

async function temporary(t:any){const dir=await mkdtemp(path.join(os.tmpdir(),'orchid-unified-'));Object.assign(process.env,{DATABASE_URL:'',SHOP_DB_DIR:dir,NODE_ENV:'test',ADMIN_INITIAL_PASSWORD:'1111'});await closeDatabase();t.after(async()=>{await closeDatabase();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('orchid-unified-'))await rm(dir,{recursive:true,force:true});});return database();}
test('Migration gom mẫu giữ giá shop, hướng dẫn nội bộ, bản xung đột và backup; chạy lại không tạo bản trùng',async t=>{
 const db=await temporary(t),before=await shop.internal(),old=structuredClone(templates);
 for(const t of old.items)t.lines=t.lines.filter((line:any)=>before.products.find(p=>p.id===line.productId)?.f!=='tt');
 old.items[0].steps='Bước nội bộ cần giữ';old.items[0].notes='Lưu ý chỉ cho sale';
 old.items[1].name+=' bản sale đã sửa';
 const first=before.recipes.find(r=>r.id===old.items[0].id)!;
 await db.query('UPDATE recipes SET data=$2::jsonb WHERE id=$1',[first.id,JSON.stringify({...first,salePrice:123456})]);
 await db.query("INSERT INTO internal_imports(id,snapshot) VALUES('legacy-json-v1','{}'::jsonb)");
 await db.query("INSERT INTO internal_documents(name,data) VALUES('templates.json',$1::jsonb)",[JSON.stringify(old)]);
 assert.equal(await db.transaction(c=>unifyAdminData(c)),true);
 const after=await shop.internal(),merged=after.recipes.find(r=>r.id===first.id)!;
 assert.equal(merged.salePrice,123456);assert.equal(merged.internalDetails!.steps,'Bước nội bộ cần giữ');
 const conflict=after.recipes.find(r=>r.id.startsWith(old.items[1].id+'-noi-bo'))!;assert.ok(conflict);assert.equal(conflict.published,false);assert.equal(conflict.staffPublished,true);assert.equal(conflict.name,old.items[1].name);assert.equal(conflict.internalDetails!.conflict,true);
 assert.equal(after.recipes.find(r=>r.id===old.items[1].id)!.name,before.recipes.find(r=>r.id===old.items[1].id)!.name);
 const backup=(await db.query<{snapshot:any}>('SELECT snapshot FROM catalog_migration_backups WHERE version=6')).rows[0].snapshot;
 assert.deepEqual(backup.documents[0].data,old);assert.ok(backup.recipes.length);
 assert.equal(await db.transaction(c=>unifyAdminData(c)),false);assert.equal((await shop.internal()).recipes.length,after.recipes.length);
 const pub=JSON.stringify(await shop.publicCatalog());assert.equal(pub.includes('Lưu ý chỉ cho sale'),false);assert.equal(pub.includes('Bước nội bộ cần giữ'),false);assert.equal(pub.includes(conflict.name),false);
});

test('Cẩm nang chung có kiểm tra phiên bản, nháp, nguồn/ảnh và lịch sử; không đổi phiên bản bảng giá',async t=>{
 const db=await temporary(t),d=await shop.internal(),start=await shop.internalGuides();
 const value={id:'guide-test',title:'Bài thử',category:'ky-thuat',summary:'Tóm tắt',body:'Nội dung thử',status:'published',img:'https://drive.google.com/file/d/guide-photo/view',sources:['https://example.test/source']};
 await assert.rejects(()=>shop.saveInternalGuide({revision:start.revision}),/không hợp lệ/);
 const created=await shop.saveInternalGuide({revision:start.revision,value});assert.equal(created.items[0].title,value.title);assert.ok(created.items[0].img.includes('thumbnail?id=guide-photo'));
 await assert.rejects(()=>shop.saveInternalGuide({revision:start.revision,value}),/đã được sửa/);
 await assert.rejects(()=>shop.saveInternalGuide({revision:created.revision,value:{...value,sources:['javascript:alert(1)']}}));
 const edited=await shop.saveInternalGuide({revision:created.revision,value:{...value,status:'draft',body:'Đã sửa'}});
 assert.equal((await shop.internal()).settings.revision,d.settings.revision);
 const store=await legacyStore.open({db,requireImport:false});const contents=await require('../../content-store').open('guides','unused',store);assert.equal((await contents.get()).items.length,0);assert.equal((await contents.get(true)).items[0].body,'Đã sửa');
 await shop.saveInternalGuide({revision:edited.revision,id:value.id},true);assert.equal((await shop.internalGuides()).items.length,0);
 const history=await shop.auditHistory({entity:'internal_content'});assert.equal(history.total,3);assert.equal(history.items[0].operation,'delete');assert.ok(history.items[1].changes.some((c:any)=>c.field==='body'&&c.after==='Đã sửa'));
});

test('Sale và khách dùng chung giá mẫu, công/đế/giới hạn; quản lý báo giá nội bộ không sửa đơn khách',async t=>{
 const db=await temporary(t);let d=await shop.internal();
 const r={...d.recipes[0],published:true,staffPublished:true,salePrice:250000,internalDetails:{steps:'Riêng sale',notes:'Nội bộ',verified:true,optionalProductIds:[]}};
 await shop.saveCatalog({kind:'recipe',revision:d.settings.revision,value:r});d=await shop.internal();
 const catalog={sharedDatabase:true,centralAdmin:true,recipes:d.recipes,products:d.products,settings:{...d.settings,laborPerPlant:d.settings.laborPerBranch},baseRules:d.baseRules};
 const draft=Pricing.blank(catalog.settings);draft.recipeId=r.id;draft.cong.mode=r.laborMode;
 for(const i of r.items){const p=d.products.find(p=>p.id===i.productId)!;draft.lines[p.f].push({lid:p.id,qty:i.quantity});}
 const quote=Pricing.quoteFromCatalog(draft,catalog),customer=priceRecipe(r.items,d.recipes.find(i=>i.id===r.id),d,true);assert.equal(quote.sell,250000);assert.equal(quote.sell,customer.total);
 assert.equal(Pricing.calculate(quote,catalog).sell,customer.total);
 const flower=d.products.find(p=>p.f==='lan')!;const swap={...flower,id:'unified_equal_flower',name:'Hoa cùng giá'};await shop.saveCatalog({kind:'product',revision:d.settings.revision,value:swap});d=await shop.internal();catalog.products=d.products;catalog.settings={...d.settings,laborPerPlant:d.settings.laborPerBranch};
 const main=r.items.find(i=>d.products.find(p=>p.id===i.productId)?.f==='lan')!;draft.lines.lan=[{lid:swap.id,qty:main.quantity}];
 const swapped=Pricing.quoteFromCatalog(draft,catalog),choices=r.items.map(i=>i.productId===main.productId?{...i,productId:swap.id}:i);assert.equal(swapped.sell,priceRecipe(choices,d.recipes.find(i=>i.id===r.id),d,true).total);
 const history={...swapped,id:'a'.repeat(20),code:'BG-UNIFIED',ts:Date.now()};await db.query('INSERT INTO internal_quotes(id,data) VALUES($1,$2::jsonb)',[history.id,JSON.stringify(history)]);
 assert.equal((await shop.internalQuotes({search:'BG-UNIFIED'})).total,1);await shop.deleteInternalQuote(history.id);assert.equal((await shop.internalQuotes({})).total,0);assert.equal((await shop.auditHistory({entity:'internal_quote'})).items[0].operation,'delete');
 for(let i=0;i<7;i++){const id=(i+1).toString(16).padStart(20,'0');await db.query('INSERT INTO internal_quotes(id,data) VALUES($1,$2::jsonb)',[id,JSON.stringify({...history,id,code:'BG-PAGE-'+i,ts:i+1})]);}
 const first=await shop.internalQuotes({page:1}),second=await shop.internalQuotes({page:2});assert.equal(first.total,7);assert.equal(first.items.length,6);assert.equal(second.items.length,1);assert.equal(first.items.some(i=>i.id===second.items[0].id),false);assert.equal((await shop.internalQuotes({search:'BG-PAGE-%'})).total,0);
 assert.equal((await db.query<{count:string}>('SELECT count(*)::text AS count FROM orders')).rows[0].count,'0');
});
