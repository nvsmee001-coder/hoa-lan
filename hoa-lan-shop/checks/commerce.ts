import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {products,settings} from '../lib/seed';
import legacyCatalog from '../lib/internal/catalog.json';
import {database,closeDatabase} from '../lib/db';
import * as shop from '../lib/shop';
import type {Product,Settings,PotBaseRule} from '../lib/types';

const readySettings:Settings={...settings,laborConfirmed:true};
const base:Product={id:'fixture-base',f:'base',name:'Đế kiểm tra',unit:'cái',price:50000,priceConfirmed:true,img:'',description:'',color:'',size:'',active:true};
const decor:Product={...base,id:'fixture-decor',f:'decor',name:'Cây phụ kiểm tra',unit:'cây',price:40000,decorKind:'foliage'};
const readyProducts:Product[]=[...products.map(p=>({...p,priceConfirmed:true})),base,decor];
const choices=[{productId:'s1',quantity:2},{productId:'s6',quantity:1}];
const included:PotBaseRule={potId:'s6',baseId:base.id,pricing:'included'};
const separate:PotBaseRule={...included,pricing:'separate'};
async function temporary(t:any){const dir=await mkdtemp(path.join(os.tmpdir(),'orchid-commerce-'));process.env.SHOP_DB_DIR=dir;process.env.ADMIN_INITIAL_PASSWORD='1111';t.after(async()=>{await closeDatabase();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('orchid-commerce-'))await rm(dir,{recursive:true,force:true});});}
async function save(kind:string,value:unknown){const d=await shop.internal();return shop.saveCatalog({kind,value,revision:d.settings.revision});}
function assertPublic(value:unknown){const forbidden=new Set(['cost','markup','labor','laborCost','laborPerBranch','laborPackage','calculation','pricing_snapshot','priceConfirmed','legacyPricing','legacyItems','staff_note','password_hash']);function visit(v:any){if(!v||typeof v!=='object')return;for(const [k,x]of Object.entries(v)){assert.equal(forbidden.has(k),false,'Private field '+k);visit(x);}}visit(value);}

test('Cành, một chậu, đế bắt buộc và giá bộ không cộng đế hai lần',()=>{
 assert.equal(products.find(p=>p.id==='s1')!.price,legacyCatalog.products[0].price);assert.equal(products.find(p=>p.id==='s1')!.unit,'cành');assert.equal(products.find(p=>p.id==='s1')!.priceConfirmed,false);
 assert.doesNotThrow(()=>shop.calculate(choices,products,readySettings));assert.doesNotThrow(()=>shop.calculate(choices,readyProducts,settings));
 const plain=shop.calculate(choices,readyProducts,readySettings);assert.equal(plain.total,930000);assert.equal(plain.branchCount,2);assert.equal(plain.calculation.laborCost,60000);
 const bundled=shop.calculate(choices,readyProducts,readySettings,'canh',[included]);assert.equal(bundled.total,930000);assert.equal(bundled.items.length,3);assert.equal(bundled.items[2].automatic,true);assert.equal(bundled.items[2].includedInPot,true);assert.equal(bundled.items[2].lineTotal,0);
 const extra=shop.calculate(choices,readyProducts,readySettings,'canh',[separate]);assert.equal(extra.total,990000);assert.equal(extra.items[2].unitPrice,65000);
 assert.equal(shop.calculate([...choices,{productId:base.id,quantity:1}],readyProducts,readySettings,'canh',[separate]).total,990000);
 assert.equal(shop.calculate([...choices,{productId:decor.id,quantity:3}],readyProducts,readySettings).total,1080000);
 assert.equal(shop.calculate(choices,readyProducts,readySettings,'goi').total,1040000);
 assert.equal(shop.calculate([{productId:'s1',quantity:3},{productId:'s3',quantity:2},{productId:'s6',quantity:1}],readyProducts,readySettings).branchCount,5);
 for(const selected of [[],[{productId:'s6',quantity:2}],[...choices,{productId:'s7',quantity:1}],[...choices,{productId:base.id,quantity:2}],[{productId:base.id,quantity:1}],[{productId:'s10',quantity:1}],[{productId:'s1',quantity:1.5}], [...choices,{productId:'s1',quantity:1}], [{productId:'s1',quantity:NaN}], [{productId:'s1',quantity:-1}], [{productId:'s1',quantity:Infinity}]])assert.throws(()=>shop.calculate(selected,readyProducts,readySettings,'canh',[separate]));
 assert.throws(()=>shop.calculate(choices,readyProducts.map(p=>p.id===base.id?{...p,active:false}:p),readySettings,'canh',[included]));
 const unpricedBase=readyProducts.map(p=>p.id===base.id?{...p,priceConfirmed:false}:p);assert.doesNotThrow(()=>shop.calculate(choices,unpricedBase,readySettings,'canh',[included]));assert.doesNotThrow(()=>shop.calculate(choices,unpricedBase,readySettings,'canh',[separate]));
});

test('Database, admin, quan hệ đế, bảo mật, idempotency và snapshot đơn bền vững',async t=>{
 await temporary(t);const initial=await shop.publicCatalog();assert.equal(initial.products.some(p=>p.f==='tt'),false);assert.equal(initial.products.find(p=>p.id==='s1')!.unitPrice,260000);assert.equal(initial.shop.acceptingRequests,true);assert.equal(initial.recipes.every(r=>r.available),true);assertPublic(initial);
 const token=await shop.login('1111');assert.equal(await shop.authenticated(token),true);await assert.rejects(()=>shop.login('bad'));
 await save('settings',readySettings);await save('product',{...products.find(p=>p.id==='s1')!,priceConfirmed:true});await save('product',base);await save('product',{...products.find(p=>p.id==='s6')!,baseRule:included});
 let d=await shop.internal();let q=await shop.createQuote({items:choices,revision:d.settings.revision});assert.equal(q.total,930000);assertPublic(q);assert.equal(q.items.find(i=>i.group==='base')!.automatic,true);
 await assert.rejects(()=>shop.createQuote({items:[{productId:'s6',quantity:2}],revision:d.settings.revision}));await assert.rejects(()=>shop.createQuote({items:[...choices,{productId:'s7',quantity:1}],revision:d.settings.revision}));await assert.rejects(()=>shop.createQuote({items:[{productId:'s10',quantity:1}],revision:d.settings.revision}));
 const original=structuredClone(d.products.find(p=>p.id==='s6')!);const revision=d.settings.revision;await assert.rejects(()=>shop.saveCatalog({revision,kind:'product',value:{...original,price:1,baseRule:{baseId:'s1',pricing:'included'}}}));d=await shop.internal();assert.equal(d.settings.revision,revision);assert.equal(d.products.find(p=>p.id==='s6')!.price,original.price);
 await assert.rejects(()=>save('product',{...base,f:'decor',decorKind:'foliage'}));
 const db=await database();await assert.rejects(()=>db.query('INSERT INTO pot_base_rules(pot_id,base_id,pricing) VALUES($1,$2,$3)',['s7','missing-base','included']));
 const date=new Date(Date.now()+86400000).toISOString().slice(0,10),input={quoteId:q.id,idempotencyKey:'one-order',name:'Khách thử',phone:'0901234567',recipient:'Người nhận',address:'Địa chỉ riêng',date,total:1,markup:0};
 const [a,b]=await Promise.all([shop.createOrder(input),shop.createOrder(input)]);assert.equal(a.token,b.token);assert.equal((await shop.adminOrders()).length,1);assert.equal((await shop.publicOrder(a.token))!.quote.total,930000);assertPublic(await shop.publicOrder(a.token));assert.equal(JSON.stringify(await shop.publicOrder(a.token)).includes('0901234567'),false);
 let order:any=(await shop.adminOrders())[0];assert.equal(order.pricing_snapshot.laborCost,60000);assert.equal(order.snapshot.items.length,3);assert.equal((await db.query<{count:string}>('SELECT count(*)::text AS count FROM order_items')).rows[0].count,'3');
 await assert.rejects(()=>shop.createOrder({...input,name:'Nội dung khác'}));
 await save('product',{...original,baseRule:separate});assert.equal((await shop.createOrder(input)).token,a.token);await assert.rejects(()=>shop.createOrder({...input,idempotencyKey:'stale-quote'}));assert.equal((await shop.publicOrder(a.token))!.quote.items.find((i:any)=>i.group==='base')!.includedInPot,true);
 d=await shop.internal();q=await shop.createQuote({items:choices,revision:d.settings.revision});assert.equal(q.total,990000);
 const spoof=await shop.createQuote({items:choices,revision:d.settings.revision,laborMode:'goi',total:1} as any);assert.equal(spoof.total,990000);
 const noPot=await shop.createQuote({items:[{productId:'s1',quantity:2}],revision:d.settings.revision});await assert.rejects(()=>shop.createOrder({...input,idempotencyKey:'no-pot',quoteId:noPot.id}));
 await save('recipe',{...d.recipes[0],name:'Mẫu kiểm tra 3 cành',items:[{productId:'s1',quantity:3},{productId:'s6',quantity:1}],reviewed:true,published:true,laborMode:'goi'});d=await shop.internal();const recipe=d.recipes[0];const rq=await shop.createQuote({items:recipe.items,revision:d.settings.revision,recipeId:recipe.id});assert.equal(rq.total,1370000);assert.equal((await shop.publicCatalog()).recipes.find(r=>r.id===recipe.id)!.branchCount,3);
 await assert.rejects(()=>shop.updateOrder(order.id,{status:'confirmed',version:new Date(order.updated_at).toISOString()}));await shop.updateOrder(order.id,{status:'contacting',version:new Date(order.updated_at).toISOString(),staffNote:'PRIVATE_NOTE',publicNote:'Đang liên hệ'});order=(await shop.adminOrders())[0];await shop.updateOrder(order.id,{status:'confirmed',confirmedTotal:950000,deliveryFee:50000,confirmationNote:'Khách đồng ý',staffNote:'PRIVATE_NOTE',version:new Date(order.updated_at).toISOString()});assert.equal(JSON.stringify(await shop.publicOrder(a.token)).includes('PRIVATE_NOTE'),false);
 await assert.rejects(()=>shop.saveCatalog({revision:1,kind:'settings',value:readySettings}));await shop.changePassword('1111','new-password-123',token);await assert.rejects(()=>shop.login('1111'));await closeDatabase();assert.equal(await shop.authenticated(await shop.login('new-password-123')),true);d=await shop.internal();assert.equal(d.baseRules[0].pricing,'separate');assert.equal(d.products.find(p=>p.id==='s1')!.priceConfirmed,true);assert.equal((await shop.publicOrder(a.token))!.quote.total,930000);assert.equal((await shop.adminOrders()).length,1);
});

test('Migration 3 không chia giá/cây, không tự đổi số cành của mẫu và không sửa đơn cũ',async t=>{
 await temporary(t);const db=await database();const legacySnapshot={id:'old-quote',total:777000,items:[{productId:'s1',name:'Hồ điệp trắng 2 cành',quantity:2,unit:'cây'}]};
 await db.transaction(async c=>{
  await c.query('DELETE FROM migrations WHERE version IN (3,4)');await c.query('DELETE FROM catalog_migration_backups WHERE version IN (3,4)');await c.query('DELETE FROM pot_base_rules');await c.query('DELETE FROM products');await c.query('DELETE FROM recipes');
  for(const p of legacyCatalog.products)await c.query('INSERT INTO products(id,data) VALUES($1,$2::jsonb)',[p.id,JSON.stringify(p)]);
  await c.query('INSERT INTO recipes(id,data) VALUES($1,$2::jsonb)',['legacy-recipe',JSON.stringify({id:'legacy-recipe',name:'Mẫu cũ',items:[{productId:'s1',quantity:3},{productId:'s6',quantity:1},{productId:'s10',quantity:2}],laborMode:'canh',published:true})]);
  await c.query('UPDATE settings SET data=$1::jsonb WHERE id=1',[JSON.stringify({...legacyCatalog.settings,quoteMinutes:30,revision:9})]);
  await c.query('INSERT INTO orders(id,code,access_token,idempotency_key,request_hash,customer,snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)',['legacy-order','OLD-1','a'.repeat(64),'old-key','old-hash','{}',JSON.stringify({...legacySnapshot,labor:{cost:30000},breakdown:{markup:30}})]);
 });
 await closeDatabase();let d=await shop.internal();const flower=d.products.find(p=>p.id==='s1')!;assert.equal(flower.price,200000);assert.equal(flower.unit,'cành');assert.equal(flower.priceConfirmed,true);assert.equal(flower.legacyPricing!.unit,'cây');assert.equal(d.settings.laborConfirmed,true);assert.equal(d.settings.laborPerBranch,30000);assert.equal(d.settings.revision,11);assert.equal(d.products.find(p=>p.id==='s10')!.active,false);assert.equal(d.recipes[0].items.find(i=>i.productId==='s1')!.quantity,3);assert.equal(d.recipes[0].items.some(i=>i.productId==='s10'),false);assert.equal(d.recipes[0].reviewed,false);
 const old=await shop.publicOrder('a'.repeat(64));assert.deepEqual(old!.quote,legacySnapshot);assertPublic(old);assert.deepEqual((await shop.adminOrders())[0].snapshot,{...legacySnapshot,labor:{cost:30000},breakdown:{markup:30}});const backup=await(await database()).query<{snapshot:any}>('SELECT snapshot FROM catalog_migration_backups WHERE version=3');assert.equal(backup.rows[0].snapshot.products.find((p:any)=>p.id==='s1').unit,'cây');
 await save('settings',{...d.settings,laborConfirmed:true});await save('product',{...flower,price:120000,priceConfirmed:true});await closeDatabase();d=await shop.internal();assert.equal(d.products.find(p=>p.id==='s1')!.price,120000);assert.equal(d.products.find(p=>p.id==='s1')!.priceConfirmed,true);assert.equal(d.settings.laborConfirmed,true);assert.deepEqual((await shop.publicOrder('a'.repeat(64)))!.quote,legacySnapshot);
});

test('Production khởi tạo bằng 1111 và đổi mật khẩu 4 ký tự không làm mất dữ liệu',async t=>{
 await temporary(t);const previous={NODE_ENV:process.env.NODE_ENV,ALLOW_LOCAL_DB:process.env.ALLOW_LOCAL_DB};
 Object.assign(process.env,{NODE_ENV:'production',ALLOW_LOCAL_DB:'1',ADMIN_INITIAL_PASSWORD:'1111'});
 try{const token=await shop.login('1111');assert.ok(await shop.authenticated(token));await shop.changePassword('1111','2222',token);await closeDatabase();assert.ok(await shop.login('2222'));assert.equal((await shop.internal()).products.length,17);}
 finally{await closeDatabase();for(const [key,value]of Object.entries(previous))if(value===undefined)delete process.env[key];else process.env[key]=value;}
});

test('Lưu trực tiếp, liên hệ/thanh toán, hoàn tất đơn và lịch sử trước–sau giữ được sau khi xóa',async t=>{
 await temporary(t);
 let d=await shop.internal();
 await save('recipe',{...d.recipes[0],reviewed:false});
 assert.equal((await shop.publicCatalog()).recipes.find(r=>r.id===d.recipes[0].id)!.available,true);
 const sku={...d.products.find(p=>p.id==='s1')!,id:'audit_sku',name:'Lan thử lịch sử',price:100000,priceConfirmed:false};
 await save('product',sku);await save('product',{...sku,name:'Lan đã sửa tên',price:123000});
 let history:any=await shop.auditHistory({entity:'product',search:'audit_sku'});
 assert.equal(history.total,2);assert.equal(history.items[0].operation,'update');
 assert.ok(history.items[0].changes.some((c:any)=>c.field==='price'&&c.before===100000&&c.after===123000));
 assert.ok(history.items[0].changes.some((c:any)=>c.field==='name'&&c.before==='Lan thử lịch sử'&&c.after==='Lan đã sửa tên'));
 d=await shop.internal();const original=d.products.find(p=>p.id==='s6')!,auditCount=(await shop.auditHistory({})).total;
 await assert.rejects(()=>save('product',{...original,price:1,baseRule:{baseId:'audit_sku',pricing:'separate'}}));
 assert.equal((await shop.auditHistory({})).total,auditCount);
 await save('settings',{...d.settings,markup:35,laborConfirmed:false});
 assert.equal((await shop.publicCatalog()).shop.acceptingRequests,true);
 d=await shop.internal();const quote=await shop.createQuote({items:[{productId:'audit_sku',quantity:2},{productId:'s6',quantity:1}],revision:d.settings.revision});
 const input={quoteId:quote.id,idempotencyKey:'contact-order',name:'Khách liên hệ',phone:'0901234567',email:'khach@example.test',secondaryPhone:'0912345678',recipient:'Người nhận',recipientPhone:'0923456789',contactMethod:'email',paymentMethod:'bank_transfer',address:'Địa chỉ thử',deliveryTime:'9–11 giờ',date:new Date(Date.now()+86400000).toISOString().slice(0,10)};
 for(const bad of [{email:'bad'},{secondaryPhone:'123'},{recipientPhone:'not-a-phone'},{contactMethod:'email',email:''},{paymentMethod:'unknown'}])await assert.rejects(()=>shop.createOrder({...input,...bad}));
 const orderResult=await shop.createOrder(input);assert.deepEqual(await shop.createOrder(input),orderResult);
 let order:any=(await shop.adminOrders())[0];assert.equal(order.customer.email,input.email);assert.equal(order.customer.secondaryPhone,input.secondaryPhone);assert.equal(order.customer.paymentMethod,'bank_transfer');
 assert.equal(JSON.stringify(await shop.publicOrder(orderResult.token)).includes(input.email),false);
 await assert.rejects(()=>shop.updateOrder(order.id,{status:'completed',confirmedTotal:quote.total,deliveryFee:0,confirmationNote:'Đã đồng ý',version:new Date(order.updated_at).toISOString()}));
 await shop.updateOrder(order.id,{status:'confirmed',customer:{email:'corrected@example.test'},confirmedTotal:quote.total,deliveryFee:0,confirmationNote:'Đã đồng ý qua điện thoại',paymentStatus:'deposit',paymentNote:'Khách cọc riêng',version:new Date(order.updated_at).toISOString()});
 order=(await shop.adminOrders())[0];await shop.updateOrder(order.id,{status:'completed',paymentStatus:'paid',version:new Date(order.updated_at).toISOString()});
 order=(await shop.adminOrders())[0];assert.equal(order.status,'completed');assert.ok(order.completed_at);assert.equal(order.payment_status,'paid');
 const tracked=await shop.publicOrder(orderResult.token);assert.ok(tracked!.completedAt);assert.equal(tracked!.events.at(-1)!.status,'completed');assertPublic(tracked);
 history=await shop.auditHistory({entity:'order',search:order.code});assert.equal(history.total,3);assert.ok(history.items.some((r:any)=>r.changes.some((c:any)=>c.field==='customer.email'&&c.before===input.email&&c.after==='corrected@example.test')));assert.equal(history.items.at(-1).actor,'Khách hàng');
 d=await shop.internal();
 await shop.deleteCatalog({kind:'product',id:'audit_sku',revision:d.settings.revision});
 assert.equal((await shop.publicCatalog()).products.some(p=>p.id==='audit_sku'),false);assert.equal((await shop.publicOrder(orderResult.token))!.quote.total,quote.total);
 const stored=await(await database()).query<{data:any}>('SELECT data FROM products WHERE id=$1',['audit_sku']);assert.ok(stored.rows[0].data.deletedAt);
 d=await shop.internal();
 const linkedBase={...base,id:'linked_base_del'};await save('product',linkedBase);
 d=await shop.internal();await save('product',{...d.products.find(p=>p.id==='s7')!,baseRule:{potId:'s7',baseId:'linked_base_del',pricing:'separate'}});
 d=await shop.internal();await shop.deleteCatalog({kind:'product',id:'linked_base_del',revision:d.settings.revision});
 assert.equal((await shop.internal()).baseRules.some(r=>r.baseId==='linked_base_del'),false);
 d=await shop.internal();const s6Del=await shop.deleteCatalog({kind:'product',id:'s6',revision:d.settings.revision});
 assert.ok(s6Del.affectedRecipes.length>0);
 assert.equal((await shop.publicCatalog()).products.some(p=>p.id==='s6'),false);
 assert.equal((await shop.publicCatalog()).recipes.some(r=>s6Del.affectedRecipes.some(a=>a.id===r.id)),false);
 assert.equal((await shop.publicOrder(orderResult.token))!.quote.total,quote.total);
 assert.ok((await shop.publicOrder(orderResult.token))!.quote.items.some((i:any)=>i.productId==='s6'));
 history=await shop.auditHistory({entity:'product',operation:'delete'});assert.equal(history.total,3);assert.ok(history.items.some((r:any)=>r.entity_id==='audit_sku'));assert.ok(history.items.some((r:any)=>r.entity_id==='s6'));
 const token=await shop.login('1111');await shop.changePassword('1111','changed-secret-123',token);
 history=await shop.auditHistory({entity:'account'});assert.equal(history.items[0].operation,'password');assert.equal(history.items[0].changes.length,0);assert.equal(JSON.stringify(history).includes('changed-secret-123'),false);
 await closeDatabase();assert.equal((await shop.auditHistory({entity:'product',operation:'delete'})).total,3);assert.ok((await shop.publicOrder(orderResult.token))!.completedAt);
});
