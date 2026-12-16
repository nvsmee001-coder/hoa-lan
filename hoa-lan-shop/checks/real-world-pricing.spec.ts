import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {database,closeDatabase} from '../lib/db';
import * as shop from '../lib/shop';
import {readCart,writeCart} from '../lib/draft';
import {calculateWholesale,calculateQuickPot,defaultWholesale,defaultQuickEstimate} from '../lib/shared/pricing-tables.cjs';

const require=createRequire(import.meta.url);
const Pricing=require('../../pricing.js');
const {importExcelDemo,EXCEL_PRODUCTS}=require('../../scripts/import-excel-demo.js');

async function temporary(t:any){
 const dir=await mkdtemp(path.join(os.tmpdir(),'orchid-real-pricing-'));
 process.env.SHOP_DB_DIR=dir;
 process.env.ADMIN_INITIAL_PASSWORD='1111';
 t.after(async()=>{await closeDatabase();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('orchid-real-pricing-'))await rm(dir,{recursive:true,force:true});});
}
async function save(kind:string,value:unknown){const d=await shop.internal();return shop.saveCatalog({kind,value,revision:d.settings.revision});}
function assertPublic(value:unknown){
 const forbidden=new Set(['cost','markup','labor','laborCost','laborPerBranch','laborPackage','calculation','pricing_snapshot','priceConfirmed','legacyPricing','legacyItems','staff_note','password_hash']);
 function visit(v:any){if(!v||typeof v!=='object')return;for(const [k,x] of Object.entries(v)){assert.equal(forbidden.has(k),false,'Private field '+k);visit(x);}}
 visit(value);
}

test('Khung giá từ–đến, hoa đã gồm công cắm và đối chiếu khớp giữa khách và sale',async t=>{
 await temporary(t);
 await save('settings',{...(await shop.internal()).settings,round:0});
 await save('product',{id:'lan_len_chau',f:'lan',name:'Hoa lan lên chậu',unit:'cành',price:null,pricingMode:'range',salePriceMin:280000,salePriceMax:350000,includesLabor:true,active:true,img:'',description:'',color:'Trắng',size:''});
 await save('product',{id:'chau_vua_demo',f:'chau',name:'Chậu sứ cỡ vừa',unit:'cái',price:null,pricingMode:'range',salePriceMin:500000,salePriceMax:1500000,potTier:'medium',active:true,img:'',description:'',color:'',size:''});
 await save('product',{id:'decor_sanh',f:'decor',decorKind:'space',name:'Decor sảnh khách sạn',unit:'gói',price:null,pricingMode:'quote',active:true,img:'',description:'Khảo sát và báo giá theo diện tích',color:'',size:''});

 // Rejects invalid range where max < min
 await assert.rejects(()=>save('product',{id:'bad_range',f:'go',name:'Lũa lỗi',unit:'khúc',price:null,pricingMode:'range',salePriceMin:5000000,salePriceMax:2000000,active:true,img:'',description:'',color:'',size:''}),/giá đến phải lớn hơn/);

 const pub=await shop.publicCatalog();
 assertPublic(pub);
 const pubFlower=pub.products.find(p=>p.id==='lan_len_chau')!;
 assert.equal(pubFlower.priceKind,'range');assert.equal(pubFlower.unitPriceMin,280000);assert.equal(pubFlower.unitPriceMax,350000);
 const pubPot=pub.products.find(p=>p.id==='chau_vua_demo')!;
 assert.equal(pubPot.potTier,'medium');assert.equal(pubPot.unitPriceMin,500000);assert.equal(pubPot.unitPriceMax,1500000);
 const pubSpace=pub.products.find(p=>p.id==='decor_sanh')!;
 assert.equal(pubSpace.priceKind,'quote');assert.equal(pubSpace.unitPrice,null);assert.equal(pubSpace.available,true);

 // 7 cành (280k-350k, đã gồm công) + Chậu vừa (500k-1,5tr) = 2.460.000 - 3.950.000 đ (khớp bảng Excel, không cộng đúp công)
 const d=await shop.internal();
 const quote=await shop.createQuote({items:[{productId:'lan_len_chau',quantity:7},{productId:'chau_vua_demo',quantity:1}],revision:d.settings.revision});
 assertPublic(quote);
 assert.equal(quote.totalMin,2460000);
 assert.equal(quote.totalMax,3950000);
 assert.equal(quote.hasQuoteOnly,false);

 // Sale calculator produces exact same range and zero extra labor
 const internalCatalog={sharedDatabase:true,centralAdmin:true,products:d.products,recipes:d.recipes,settings:{...d.settings,laborPerPlant:d.settings.laborPerBranch},baseRules:d.baseRules};
 const saleDraft=Pricing.blank(internalCatalog.settings);
 saleDraft.lines.lan=[{lid:'lan_len_chau',qty:7}];
 saleDraft.lines.chau=[{lid:'chau_vua_demo',qty:1}];
 const saleQuote=Pricing.quoteFromCatalog(saleDraft,internalCatalog);
 assert.equal(saleQuote.sellMin,2460000);
 assert.equal(saleQuote.sellMax,3950000);
 assert.equal(saleQuote.laborCost,0);

 // Adding a quote-only item flags hasQuoteOnly while keeping priced range
 const quoteWithSpace=await shop.createQuote({items:[{productId:'lan_len_chau',quantity:7},{productId:'chau_vua_demo',quantity:1},{productId:'decor_sanh',quantity:1}],revision:d.settings.revision});
 assert.equal(quoteWithSpace.totalMin,2460000);
 assert.equal(quoteWithSpace.totalMax,3950000);
 assert.equal(quoteWithSpace.hasQuoteOnly,true);

 // Direct priced order MUST reject quote with quote-only item; consultation accepts it cleanly without requiring pot
 await assert.rejects(()=>shop.createOrder({quoteId:quoteWithSpace.id,idempotencyKey:'quote-only-blocked',name:'Khách thử',phone:'0909123456',deliveryLater:true,contactMethod:'phone',paymentMethod:'discuss'}),/hạng mục báo giá riêng/);
 const consultSpace=await shop.createConsultation({idempotencyKey:'consult-space-1',name:'Khách sạn ABC',phone:'0909123456',contactMethod:'phone',items:[{productId:'decor_sanh',quantity:1}],brief:{notes:'Decor sảnh lễ tân 20m2',keep:'',flexible:'',budget:null,owned:[],photos:[],links:[],sourceId:''}});
 const consultTracked=await shop.publicOrder(consultSpace.token);
 assert.equal(consultTracked!.kind,'consultation');
 assert.equal(consultTracked!.quote.total,null);
 assert.equal(consultTracked!.quote.items.length,1);

 // Draft readCart preserves wholesale and estimate views
 for(const v of ['wholesale','estimate']){
  const restored=readCart(writeCart({items:[],sourceId:'',sourceName:'',budget:'',step:0,summaryTab:'chau',view:v}));
  assert.equal(restored!.view,v);
 }

 // Submitting a ranged order preserves min/max snapshot and allows single confirmedTotal
 const orderRes=await shop.createOrder({quoteId:quote.id,idempotencyKey:'range-order-1',name:'Khách đặt khung giá',phone:'0909123456',deliveryLater:true,contactMethod:'phone',paymentMethod:'discuss'});
 const tracked=await shop.publicOrder(orderRes.token);
 assertPublic(tracked);
 assert.equal(tracked!.quote.totalMin,2460000);
 assert.equal(tracked!.quote.totalMax,3950000);
 const adminOrder=(await shop.adminOrders())[0];
 await shop.updateOrder(adminOrder.id,{status:'confirmed',confirmedTotal:3100000,deliveryFee:0,confirmationNote:'Chốt mẫu thật',customer:{recipient:'Người nhận',address:'123 Lê Lợi',date:new Date(Date.now()+86400000).toISOString().slice(0,10)},version:new Date(adminOrder.updated_at).toISOString()});
 assert.equal((await shop.publicOrder(orderRes.token))!.confirmedTotal,3100000);
});

test('Bảng giá sỉ, điều kiện đặt trước, ma trận ước tính lên chậu và đơn đặt sỉ không cần chậu',async t=>{
 await temporary(t);
 // Verify exact Excel math on shared calculator
 const pre10=calculateWholesale({mode:'preorder',regularQty:10,yellowQty:0},defaultWholesale);
 assert.equal(pre10.totalMin,1250000);assert.equal(pre10.totalMax,1250000);
 const preYellow10=calculateWholesale({mode:'preorder',regularQty:0,yellowQty:10},defaultWholesale);
 assert.equal(preYellow10.totalMin,1300000);
 const walkin20=calculateWholesale({mode:'walkin',regularQty:20,yellowQty:0},defaultWholesale);
 assert.equal(walkin20.totalMin,3800000);assert.equal(walkin20.totalMax,4000000);

 const pot7=calculateQuickPot({branches:7,potTier:'medium',includeWood:true,includeDecorCombo:true},defaultQuickEstimate);
 assert.equal(pot7.flowerMin,1960000);assert.equal(pot7.flowerMax,2450000);
 assert.equal(pot7.totalMin,4560000);assert.equal(pot7.totalMax,9250000);

 // Save wholesale conditions in settings
 const current=(await shop.internal()).settings;
 await save('settings',{...current,wholesale:{...defaultWholesale,minPreorderDays:3,minPreorderQty:20,depositPercent:30},quickEstimate:defaultQuickEstimate});

 // Reject invalid wholesale range in settings
 await assert.rejects(async()=>save('settings',{...(await shop.internal()).settings,wholesale:{...defaultWholesale,walkinMinPrice:250000,walkinMaxPrice:200000}}),/lớn hơn hoặc bằng/);

 // Enforce minPreorderQty and minPreorderDays on preorder
 await assert.rejects(()=>shop.createWholesaleOrder({idempotencyKey:'ws-too-few',mode:'preorder',regularQty:10,yellowQty:0,name:'Shop Hoa',phone:'0901234567',deliveryLater:true}),/tối thiểu 20 cành/);
 const tomorrow=new Date(Date.now()+86400000).toISOString().slice(0,10);
 await assert.rejects(()=>shop.createWholesaleOrder({idempotencyKey:'ws-too-soon',mode:'preorder',regularQty:20,yellowQty:0,name:'Shop Hoa',phone:'0901234567',deliveryLater:false,recipient:'A',address:'HCM',date:tomorrow}),/đặt trước tối thiểu 3 ngày/);

 // Valid preorder wholesale order (30 regular + 20 yellow = 30*125k + 20*130k = 6.350.000 đ, deposit 30% = 1.905.000 đ)
 const in5Days=new Date(Date.now()+5*86400000).toISOString().slice(0,10);
 const wsInput={idempotencyKey:'ws-ok-1',mode:'preorder',regularQty:30,yellowQty:20,name:'Đại lý Hoa Lan',phone:'0901234567',deliveryLater:false,recipient:'Anh Minh',address:'Quận 1',date:in5Days,contactMethod:'phone',paymentMethod:'bank_transfer'};
 const [a,b]=await Promise.all([shop.createWholesaleOrder(wsInput),shop.createWholesaleOrder(wsInput)]);
 assert.equal(a.token,b.token);
 const tracked=await shop.publicOrder(a.token);
 assertPublic(tracked);
 assert.equal(tracked!.quote.orderType,'wholesale');
 assert.equal(tracked!.quote.totalMin,6350000);
 assert.equal(tracked!.quote.totalMax,6350000);
 assert.equal(tracked!.quote.wholesale!.depositMin,1905000);
 assert.equal(tracked!.quote.wholesale!.totalQty,50);

 // Valid walkin wholesale order (range 190k-200k)
 const walkinRes=await shop.createWholesaleOrder({idempotencyKey:'ws-walkin-1',mode:'walkin',regularQty:15,yellowQty:5,name:'Khách lấy ngay',phone:'0912345678',deliveryLater:true,contactMethod:'zalo',paymentMethod:'cash_on_delivery'});
 const walkinTracked=await shop.publicOrder(walkinRes.token);
 assert.equal(walkinTracked!.quote.totalMin,3800000);
 assert.equal(walkinTracked!.quote.totalMax,4000000);
});

test('Script nạp dữ liệu Excel an toàn, idempotent, không đè ảnh admin và hiển thị đủ 17 mục trên trang khách',async t=>{
 await temporary(t);
 const db=await database();
 const first=await importExcelDemo(db);
 assert.equal(first.inserted,EXCEL_PRODUCTS.length);
 assert.equal(first.skipped,0);

 // All 17 imported items appear publicly despite empty images / general names / quote-only pricing
 const pub=await shop.publicCatalog();
 assertPublic(pub);
 for(const item of EXCEL_PRODUCTS){
  const found=pub.products.find(p=>p.id===item.id);
  assert.ok(found,'Missing public Excel item: '+item.id);
  assert.equal(found!.available,true);
 }

 // Exact Excel math: 7 cành Hoa lan lên chậu + 1 Chậu vừa = 2.460.000 - 3.950.000 (with round=0)
 await save('settings',{...(await shop.internal()).settings,round:0});
 const d=await shop.internal();
 const q=await shop.createQuote({items:[{productId:'xl_lan_len_chau',quantity:7},{productId:'xl_chau_vua',quantity:1}],revision:d.settings.revision});
 assert.equal(q.totalMin,2460000);
 assert.equal(q.totalMax,3950000);

 // Admin uploads a real photo to xl_chau_nho; re-running import preserves it (both default and --overwrite)
 const smallPot=d.products.find(p=>p.id==='xl_chau_nho')!;
 await save('product',{...smallPot,img:'https://example.test/chau-nho-real.jpg'});
 const second=await importExcelDemo(db);
 assert.equal(second.inserted,0);
 assert.equal(second.skipped,EXCEL_PRODUCTS.length);
 assert.equal((await shop.internal()).products.find(p=>p.id==='xl_chau_nho')!.img,'https://example.test/chau-nho-real.jpg');

 const forced=await importExcelDemo(db,{overwrite:true,hideOldSeed:true});
 assert.equal(forced.updated,EXCEL_PRODUCTS.length);
 assert.ok(forced.hiddenOld>0);
 assert.equal((await shop.internal()).products.find(p=>p.id==='xl_chau_nho')!.img,'https://example.test/chau-nho-real.jpg');
 // Old products were hidden (not deleted), only xl_* remain active publicly
 const pubAfterHide=await shop.publicCatalog();
 assert.equal(pubAfterHide.products.length,EXCEL_PRODUCTS.length);
 assert.ok((await shop.internal()).products.some(p=>p.id==='s1'&&p.active===false));
});
