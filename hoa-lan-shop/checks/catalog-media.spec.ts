import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';import os from 'node:os';
import {database,closeDatabase} from '../lib/db';
import * as shop from '../lib/shop';
import {storeCatalogImage,readCatalogImage} from '../lib/catalog-media';
import {storeCustomerImage,readCustomerImage} from '../lib/customer-media';
import {cleanupMedia} from '../lib/media-maintenance';
import {imageUrl,displayImage} from '../lib/shared/images.cjs';
import {emptyBrief} from '../lib/request-brief';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9YGmZY0AAAAASUVORK5CYII=','base64');
async function temporary(t:any){const dir=await mkdtemp(path.join(os.tmpdir(),'orchid-image-admin-'));process.env.SHOP_DB_DIR=path.join(dir,'db');process.env.SHOP_MEDIA_DIR=path.join(dir,'media');process.env.ADMIN_INITIAL_PASSWORD='1111';t.after(async()=>{await closeDatabase();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('orchid-image-admin-'))await rm(dir,{recursive:true,force:true});});}
const save=async(kind:string,value:unknown)=>shop.saveCatalog({kind,value,revision:(await shop.internal()).settings.revision});
test('Ảnh admin cùng URL cho catalog; đơn giữ ảnh thành phần và mẫu lúc đặt, cả khi ảnh mới thay thế',async t=>{
 await temporary(t);const image=await storeCatalogImage(png),second=await storeCatalogImage(png),d=await shop.internal(),flower=d.products.find(p=>p.id==='s1')!;
 assert.equal(imageUrl(image.url),image.url);assert.equal(displayImage(image.url,'https://dathoa.smee.vn'),'https://dathoa.smee.vn'+image.url);
 await save('product',{...flower,img:image.url});const recipe={...d.recipes[0],image:image.url,items:[{productId:'s1',quantity:2},{productId:'s6',quantity:1}],published:true};await save('recipe',recipe);
 const catalog=await shop.publicCatalog();assert.equal(catalog.products.find(p=>p.id==='s1')!.img,image.url);assert.equal(catalog.recipes.find(r=>r.id===recipe.id)!.image,image.url);
 const quote=await shop.createQuote({recipeId:recipe.id,items:recipe.items,revision:catalog.shop.revision});assert.equal(quote.items[0].img,image.url);assert.equal(quote.recipe!.image,image.url);assert.equal(quote.recipe!.modified,false);
 const order=await shop.createOrder({quoteId:quote.id,idempotencyKey:'images',name:'Khách',phone:'0901234567',deliveryLater:true});
 await save('product',{...flower,img:second.url});await save('recipe',{...recipe,image:second.url});
 const tracked=(await shop.publicOrder(order.token))!;assert.equal(tracked.quote.items[0].img,image.url);assert.equal(tracked.quote.recipe!.image,image.url);assert.equal((await shop.publicCatalog()).products.find(p=>p.id==='s1')!.img,second.url);
 const db=await database();await db.query("UPDATE catalog_media SET created_at=now()-interval '40 days',last_reference_at=now()-interval '40 days'");await cleanupMedia();assert.equal((await readCatalogImage(image.id)).contentType,'image/png');assert.equal((await readCatalogImage(second.id)).contentType,'image/png');
 await assert.rejects(()=>save('product',{...flower,img:'/api/catalog-media/'+'0'.repeat(64)}),/không còn/);assert.equal((await shop.adminOrder((await shop.adminOrders())[0].id)).events.length,1);
});
test('Dọn ảnh theo trạng thái; không xóa ảnh danh mục còn dùng, ảnh có trong snapshot hoặc đơn đang xử lý',async t=>{
 await temporary(t);const db=await database(),unused=await storeCatalogImage(png),used=await storeCatalogImage(png);const d=await shop.internal();await save('product',{...d.products[0],img:used.url});
 await db.query("UPDATE catalog_media SET last_reference_at=now()-interval '40 days'");
 const orphan=await storeCustomerImage(png);await db.query("UPDATE customer_media SET created_at=now()-interval '25 hours' WHERE id=$1",[orphan.id]);
 const cases=[] as {id:string;photo:string;status:string}[];for(const status of ['completed','cancelled','contacting']){const photo=await storeCustomerImage(png),r=await shop.createConsultation({idempotencyKey:status,name:'Khách',phone:'0901234567',brief:{...emptyBrief(),photos:[{...photo,caption:'Ảnh',kind:'inspiration'}]}});const order=(await shop.adminOrders()).find(o=>o.access_token===r.token)|| (await db.query<{id:string}>('SELECT id FROM orders WHERE access_token=$1',[r.token])).rows[0];await db.query("UPDATE orders SET status=$2,updated_at=now()-interval '100 days',completed_at=CASE WHEN $2='completed' THEN now()-interval '100 days' ELSE NULL END WHERE id=$1",[order.id,status]);cases.push({id:order.id,photo:photo.id,status});}
 const result=await cleanupMedia();assert.equal(result.catalog,1);assert.equal(result.customer,3);await assert.rejects(()=>readCatalogImage(unused.id));assert.ok(await readCatalogImage(used.id));await assert.rejects(()=>readCustomerImage(orphan.id));for(const c of cases){assert.ok(await shop.adminOrder(c.id));if(c.status==='contacting')assert.ok(await readCustomerImage(c.photo));else await assert.rejects(()=>readCustomerImage(c.photo));}
});
test('Hạn mức danh mục và khách độc lập, ảnh danh mục giới hạn 400 KB và không nhận đường dẫn tùy ý',async t=>{
 await temporary(t);await assert.rejects(()=>storeCatalogImage(Buffer.alloc(400001)),/400 KB/);await assert.rejects(()=>readCatalogImage('../data'),/Không tìm/);assert.throws(()=>imageUrl('/api/customer-media/'+'a'.repeat(64)));
 const old=process.env.CATALOG_MEDIA_LIMIT_MB;process.env.CATALOG_MEDIA_LIMIT_MB='1';try{const bytes=Buffer.alloc(390000);png.copy(bytes);await storeCatalogImage(bytes);await storeCatalogImage(bytes);await assert.rejects(()=>storeCatalogImage(bytes),/Kho ảnh danh mục/);assert.ok(await storeCustomerImage(png));}finally{if(old===undefined)delete process.env.CATALOG_MEDIA_LIMIT_MB;else process.env.CATALOG_MEDIA_LIMIT_MB=old;}
});
