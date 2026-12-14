import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {database,closeDatabase} from '../lib/db';
import * as shop from '../lib/shop';
import {storeCustomerImage,readCustomerImage,imageType,maxImageBytes} from '../lib/customer-media';
import {emptyBrief,validateBrief} from '../lib/request-brief';
import {limitedBody} from '../lib/request-body';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9YGmZY0AAAAASUVORK5CYII=','base64');
async function temporary(t:any){const dir=await mkdtemp(path.join(os.tmpdir(),'orchid-journey-'));process.env.SHOP_DB_DIR=path.join(dir,'db');process.env.SHOP_MEDIA_DIR=path.join(dir,'media');process.env.ADMIN_INITIAL_PASSWORD='1111';t.after(async()=>{await closeDatabase();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('orchid-journey-'))await rm(dir,{recursive:true,force:true});});return dir;}
test('Tư vấn nhận ảnh, chậu/hoa khách cung cấp, chưa có giá; giữ ảnh sau restart và gửi lại không trùng',async t=>{
 await temporary(t);const image=await storeCustomerImage(png);assert.equal(image.id.length,64);assert.equal((await readCustomerImage(image.id)).contentType,'image/png');
 const brief={...emptyBrief(),notes:'Giữ dáng nghiêng trong ảnh, đổi sang hoa trắng',keep:'Dáng nghiêng',flexible:'Có thể thay cây lá phụ',budget:1500000,owned:[{group:'chau',description:'Chậu nhà tôi, miệng 35 cm',quantity:1},{group:'lan',description:'Hoa có sẵn',quantity:8}],photos:[{...image,kind:'inspiration',caption:'Dáng này, chậu của tôi'}],links:['https://example.com/reference']};
 const input={idempotencyKey:'idea-test',name:'Khách ý tưởng',phone:'0901234567',brief};
 const result=await shop.createConsultation(input);assert.deepEqual(await shop.createConsultation(input),result);await assert.rejects(()=>shop.createConsultation({...input,name:'Khác'}),/nội dung khác/);
 let order=await shop.publicOrder(result.token);assert.equal(order!.kind,'consultation');assert.equal(order!.quote.total,null);assert.deepEqual(order!.quote.items,[]);assert.equal(order!.brief.owned.length,2);assert.equal(order!.brief.photos[0].caption,'Dáng này, chậu của tôi');
 const publicText=JSON.stringify(order);for(const hidden of [image.claim,'claim_hash','pricing_snapshot','0901234567','laborCost','markup'])assert.equal(publicText.includes(hidden),false,hidden);
 const admin=(await shop.adminOrders({page:'1',kind:'consultation'})).items[0];assert.equal(admin.customer.address,'');assert.equal(admin.customer.date,'');assert.equal(admin.customer.deliveryLater,true);assert.equal(admin.snapshot.total,null);
 await closeDatabase();assert.deepEqual((await readCustomerImage(image.id)).bytes,png);order=await shop.publicOrder(result.token);assert.equal(order!.brief.owned[0].group,'chau');
 await assert.rejects(()=>shop.createConsultation({...input,idempotencyKey:'reuse-image'}),/Ảnh đã hết hạn, đã gửi/);
 const another=await storeCustomerImage(png),badClaim={...brief,photos:[{...another,claim:'0'.repeat(64),kind:'owned',caption:''}]};await assert.rejects(()=>shop.createConsultation({...input,idempotencyKey:'bad-claim',brief:badClaim}),/Ảnh đã hết hạn/);assert.equal((await shop.adminOrders()).length,1);
 const saved=await shop.adminOrder(admin.id),history=await shop.auditHistory({entity:'order'});assert.equal(JSON.stringify(history).includes(image.claim),false);
 const contact={...saved.customer,recipient:'Người nhận',address:'Địa chỉ giao',date:'2030-01-01'},common={version:new Date(saved.updated_at).toISOString(),status:'confirmed',confirmedTotal:1500000,deliveryFee:0,confirmationNote:'Khách đồng ý qua điện thoại',customer:contact};
 await assert.rejects(()=>shop.updateOrder(saved.id,common),/phương án thực hiện/);
 await assert.rejects(()=>shop.updateOrder(saved.id,{...common,proposal:{design:'Sử dụng 8 cành của khách và chậu riêng, cửa hàng hoàn thiện',resourcesStatus:'pending'}}),/kiểm tra/);
 await shop.updateOrder(saved.id,{...common,proposal:{design:'Sử dụng 8 cành của khách và chậu riêng, cửa hàng hoàn thiện',keep:'Dáng nghiêng',flexible:'Cây lá theo thực tế',resourcesStatus:'accepted'}});
 const tracked=(await shop.publicOrder(result.token))!;assert.equal(tracked.confirmedTotal,1500000);assert.equal(tracked.proposal.keep,'Dáng nghiêng');assert.equal(tracked.quote.total,null);
 const updated=await shop.adminOrder(saved.id);await shop.updateOrder(saved.id,{version:new Date(updated.updated_at).toISOString(),status:'completed'});assert.equal((await shop.publicOrder(result.token))!.status,'completed');
});
test('Đặt nhanh giữ nguyên kiểm tra giá; chỉ được để thông tin giao sau khi yêu cầu rõ ràng',async t=>{
 await temporary(t);const catalog=await shop.publicCatalog(),recipe=catalog.recipes.find(r=>r.available)!;
 const quote=await shop.createQuote({recipeId:recipe.id,items:recipe.items,revision:catalog.shop.revision});
 const input={name:'Khách nhanh',phone:'0901234567',quoteId:quote.id,idempotencyKey:'quick'};
 await assert.rejects(()=>shop.createOrder(input));
 const result=await shop.createOrder({...input,deliveryLater:true});assert.equal((await shop.publicOrder(result.token))!.quote.total,quote.total);
 const order=(await shop.adminOrders())[0];await shop.updateOrder(order.id,{version:new Date(order.updated_at).toISOString(),status:'contacting'});const contacting=await shop.adminOrder(order.id);
 await assert.rejects(()=>shop.updateOrder(order.id,{version:new Date(contacting.updated_at).toISOString(),status:'confirmed',confirmedTotal:quote.total,deliveryFee:0,confirmationNote:'Khách đồng ý'}),/Tên người nhận/);
 const proposal=await shop.createConsultation({name:'Khách chọn dở',phone:'0901234567',idempotencyKey:'partial',items:[{productId:'s1',quantity:2}],brief:emptyBrief()});assert.equal((await shop.publicOrder(proposal.token))!.quote.total,null);
 await assert.rejects(()=>shop.createConsultation({name:'Khách',phone:'0901234567',idempotencyKey:'two-pots',items:[{productId:'s6',quantity:1}],brief:{...emptyBrief(),owned:[{group:'chau',description:'Chậu của tôi',quantity:1}]}}),/mỗi yêu cầu dùng một chậu/);
 assert.equal((await shop.adminOrders({page:'1',kind:'priced'})).total,1);assert.equal((await shop.adminOrders({page:'1',kind:'consultation'})).total,1);
});
test('Ràng buộc ảnh/link/đồ có sẵn và giới hạn body áp dụng ở server',async t=>{
 await temporary(t);assert.throws(()=>imageType(Buffer.from('<svg onload="evil()"></svg>')),/Chỉ nhận ảnh/);await assert.rejects(()=>storeCustomerImage(new Uint8Array(maxImageBytes+1)),/400 KB/);
 await assert.rejects(()=>readCustomerImage('../etc/passwd'),/Không tìm thấy/);
 for(const change of [{links:['javascript:alert(1)']},{links:['https://user:pass@example.com']},{owned:[{group:'lan',quantity:1.5,description:''}]},{owned:[{group:'chau',quantity:2,description:''}]},{owned:[{group:'chau',quantity:1,description:''},{group:'chau',quantity:1,description:''}]},{photos:Array(6).fill({})}])assert.throws(()=>validateBrief({...emptyBrief(),...change}));
 const image=await storeCustomerImage(png);await(await database()).query("UPDATE customer_media SET created_at=now()-interval '49 hours' WHERE id=$1",[image.id]);await assert.rejects(()=>readCustomerImage(image.id),/hết hạn/);
 await assert.rejects(()=>limitedBody(new Request('http://localhost',{method:'POST',body:'123456789'}),5),/quá lớn/);assert.equal(new TextDecoder().decode(await limitedBody(new Request('http://localhost',{method:'POST',body:'123'}),5)),'123');
 const oldLimit=process.env.SHOP_MEDIA_LIMIT_MB;process.env.SHOP_MEDIA_LIMIT_MB='1';try{const large=Buffer.alloc(390000);png.copy(large);await storeCustomerImage(large);await storeCustomerImage(large);await assert.rejects(()=>storeCustomerImage(large),/giới hạn/);}finally{if(oldLimit===undefined)delete process.env.SHOP_MEDIA_LIMIT_MB;else process.env.SHOP_MEDIA_LIMIT_MB=oldLimit;}
});
