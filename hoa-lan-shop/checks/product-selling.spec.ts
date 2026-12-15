import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';import path from 'node:path';import os from 'node:os';
import {database,closeDatabase} from '../lib/db';
import * as shop from '../lib/shop';
import {priceConfiguration} from '../lib/configuration';
import {priceRecipe} from '../lib/recipe-pricing';
import {productMissing} from '../lib/shared/catalog-readiness.cjs';
import {validQuantity} from '../lib/shared/product-selling.cjs';
import {guideFor} from '../lib/shared/selection-guidance.cjs';
import type {Product,Settings,Recipe} from '../lib/types';
const require=createRequire(import.meta.url),pricing=require('../../pricing.js');
const flower:Product={id:'flower',name:'Hoa',f:'lan',unit:'cành',price:100,img:'',description:'',color:'',size:'',active:true,priceConfirmed:true};
const pot:Product={...flower,id:'pot',name:'Chậu',f:'chau',unit:'cái',price:10};
const combo:Product={...flower,id:'combo',name:'Combo decor',f:'decor',unit:'bộ',price:50,pricingMode:'fixed',salePrice:300,quantityStep:1};
const settings:Settings={shopName:'Shop',tagline:'',phone:'',markup:20,round:0,laborPerBranch:10,laborPackage:100,defaultLaborMode:'canh',laborConfirmed:true,quoteMinutes:30,revision:1};
function staff(items:any[],products:Product[],rules:any[]=[]){const q=pricing.blank({...settings,laborPerPlant:settings.laborPerBranch});for(const i of items){const p=products.find(p=>p.id===i.productId)!;q.lines[p.f].push({lid:p.id,qty:i.quantity});}return pricing.quoteFromCatalog(q,{centralAdmin:true,sharedDatabase:true,products,recipes:[],baseRules:rules,settings:{...settings,laborPerPlant:settings.laborPerBranch}});}
test('Combo giá bán cố định không cộng tỷ lệ; hai công thức cùng giá, thiếu vốn không tự báo lãi',()=>{
 const products=[flower,pot,combo],items=[{productId:'flower',quantity:2},{productId:'pot',quantity:1},{productId:'combo',quantity:1}];
 const priced=priceConfiguration(items,products,settings,[],'canh',true),internal=staff(items,products);assert.equal(priced.total,576);assert.equal(internal.sell,576);assert.equal(priced.items.find(i=>i.productId==='combo')!.unitPrice,300);assert.equal(priced.cost,280);assert.equal(internal.profit,296);
 const base:Product={...combo,id:'base',f:'base',unit:'cái',salePrice:50},rules=[{potId:'pot',baseId:'base',pricing:'separate' as const}],withBase=[...products,base];const extra=priceConfiguration(items,withBase,settings,rules);assert.equal(extra.total,626);const baseStaff=staff(items,withBase,rules);assert.equal(baseStaff.sell,626);assert.equal(baseStaff.lines.base[0].pricingMode,'fixed');assert.equal(pricing.calculate(baseStaff).sell,626);
 const unknown=products.map(p=>p.id==='combo'?{...p,price:null}:p);assert.equal(productMissing(unknown[2]).length,0);assert.equal(priceConfiguration(items,unknown,settings).total,576);assert.equal(staff(items,unknown).profit,null);assert.equal(staff(items,unknown).costKnown,false);
 const formula=products.map(p=>p.id==='combo'?{...p,pricingMode:'cost' as const}:p);assert.equal(priceConfiguration(items,formula,settings).total,336);
});
test('Bán kg hoặc đơn vị riêng giữ đúng bước, số lượng lẻ không làm sai giá giữa sale và khách',()=>{
 const wood:Product={...flower,id:'wood',f:'go',unit:'kg',price:200,quantityStep:0.1},products=[flower,pot,combo,wood],items=[{productId:'flower',quantity:2},{productId:'pot',quantity:1},{productId:'wood',quantity:0.5}];
 assert.equal(priceConfiguration(items,products,settings).total,396);assert.equal(staff(items,products).sell,396);assert.equal(validQuantity(wood,0.3),true);assert.equal(validQuantity(wood,0.15),false);assert.equal(validQuantity(combo,0.5),false);assert.equal(validQuantity({...wood,unit:'khay riêng',quantityStep:0.25},0.75),true);
 assert.throws(()=>priceConfiguration([{productId:'wood',quantity:0.15}],products,settings));assert.throws(()=>staff([{productId:'wood',quantity:0.15}],products));
});
test('Hoa theo cây khai báo số cành; hoa cân không rõ số cành dùng công trọn gói, không áp giới hạn cành tùy tiện',()=>{
 const plant:Product={...flower,unit:'cây',branchesPerUnit:2,quantityStep:1},items=[{productId:'flower',quantity:3},{productId:'pot',quantity:1}];
 assert.equal(productMissing({...plant,branchesPerUnit:null}).length,1);const q=priceConfiguration(items,[plant,pot],settings);assert.equal(q.branchCount,6);assert.equal(q.laborCost,60);assert.equal(staff(items,[plant,pot]).sell,q.total);
 const weighted={...flower,unit:'kg',branchesPerUnit:null,packageLabor:true,quantityStep:0.1},choices=[{productId:'flower',quantity:0.5},{productId:'pot',quantity:1}],recipe:Recipe={id:'r',name:'Mẫu',subtitle:'',occasion:'',space:'',colors:'',image:'',published:true,featured:false,reviewed:true,laborMode:'canh',items:choices,salePrice:1000};
 const catalog={products:[weighted,pot],settings,baseRules:[]};const full=priceRecipe(choices,recipe,catalog,true);assert.equal(full.total,1000);assert.equal(full.branchCountKnown,false);assert.equal(full.hasMainFlowers,true);assert.equal(full.calculation.laborMode,'goi');assert.equal(staff(choices,catalog.products).sell,priceConfiguration(choices,catalog.products,settings).total);
 assert.throws(()=>priceRecipe(choices,{...recipe,customization:{allowedGroups:['lan'],minBranches:1,maxBranches:null,minPrice:null}},catalog,true),/số cành/);
});
test('Admin lưu chế độ giá/đơn vị/hướng dẫn, đơn giữ giá cũ; dữ liệu sai không làm đổi danh mục',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'orchid-selling-'));process.env.SHOP_DB_DIR=path.join(dir,'db');process.env.ADMIN_INITIAL_PASSWORD='1111';t.after(async()=>{await closeDatabase();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('orchid-selling-'))await rm(dir,{recursive:true,force:true});});
 const save=async(kind:string,value:any)=>shop.saveCatalog({kind,value,revision:(await shop.internal()).settings.revision});let d=await shop.internal();const p={...d.products.find(p=>p.f==='go')!,id:'combo-config',name:'Combo cấu hình',unit:'bộ',price:null,pricingMode:'fixed',salePrice:300000,quantityStep:1,selectionGuide:'Một bộ gồm các món được cửa hàng mô tả.'};await save('product',p);
 const settingsValue={...d.settings,selectionGuides:{chau:'Chọn đúng một chậu.',decor:'Xem combo và số bộ.'}};await save('settings',settingsValue);let catalog=await shop.publicCatalog();assert.equal(catalog.products.find(i=>i.id===p.id)!.unitPrice,300000);assert.equal(catalog.products.find(i=>i.id===p.id)!.selectionGuide,p.selectionGuide);assert.equal(guideFor(catalog.shop,'decor'),'Xem combo và số bộ.');assert.equal('pricingMode' in catalog.products.find(i=>i.id===p.id)!,false);
 const items=[{productId:'s1',quantity:1},{productId:'s6',quantity:1},{productId:p.id,quantity:1}],quote=await shop.createQuote({items,revision:catalog.shop.revision}),order=await shop.createOrder({quoteId:quote.id,idempotencyKey:'selling-snapshot',name:'Khách',phone:'0901234567',deliveryLater:true});
 await save('product',{...p,salePrice:500000});assert.equal((await shop.publicOrder(order.token))!.quote.items.find(i=>i.productId===p.id)!.unitPrice,300000);assert.equal((await shop.publicCatalog()).products.find(i=>i.id===p.id)!.unitPrice,500000);
 const before=(await shop.internal()).settings.revision;for(const invalid of [{...p,quantityStep:0},{...p,quantityStep:0.00000001},{...p,salePrice:-1},{...p,pricingMode:'invalid'}])await assert.rejects(()=>save('product',invalid));assert.equal((await shop.internal()).settings.revision,before);await assert.rejects(()=>save('settings',{...settingsValue,selectionGuides:{invalid:'Nội dung'}}));
 await closeDatabase();assert.equal((await shop.internal()).products.find(i=>i.id===p.id)!.salePrice,500000);assert.ok(await database());
});
