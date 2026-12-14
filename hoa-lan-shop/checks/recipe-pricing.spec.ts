import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {priceRecipe} from '../lib/recipe-pricing';
import {priceConfiguration} from '../lib/configuration';
import {settings as seedSettings} from '../lib/seed';
import {database,closeDatabase} from '../lib/db';
import * as shop from '../lib/shop';
import type {Product,Recipe,Settings,PotBaseRule} from '../lib/types';

const product=(id:string,f:Product['f'],price:number):Product=>({id,f,price,name:id,unit:f==='lan'?'cành':'cái',active:true,priceConfirmed:true,img:'',description:'',color:'',size:''});
const products=[product('flower-a','lan',200000),product('flower-b','lan',200000),product('flower-cheap','lan',180000),product('pot','chau',500000),product('pot-upgrade','chau',800000),product('base-included','base',100000),product('base-extra','base',200000)];
const settings:Settings={...seedSettings,markup:0,round:0,laborPerBranch:0,laborPackage:0,defaultLaborMode:'canh'};
const items=[{productId:'flower-a',quantity:10},{productId:'pot',quantity:1}];
const recipe:Recipe={id:'bundle-test',name:'Mẫu kiểm tra',subtitle:'',occasion:'',space:'',colors:'',image:'',published:true,featured:false,reviewed:true,laborMode:'canh',salePrice:2000000,items};
const d={products,settings,baseRules:[] as PotBaseRule[]};
test('Giá mẫu giữ khoản ưu đãi: nguyên mẫu, đổi ngang giá, nâng cấp và đổi rẻ hơn',()=>{
 assert.equal(priceConfiguration(items,products,settings).total,2500000);
 const original=priceRecipe(items,recipe,d);assert.equal(original.total,2000000);assert.equal(original.recipePricing!.modified,false);
 const equal=priceRecipe([{productId:'flower-b',quantity:10},{productId:'pot',quantity:1}],recipe,d);
 assert.equal(equal.total,2000000);assert.equal(equal.recipePricing!.adjustment,0);assert.equal(equal.recipePricing!.modified,true);
 assert.equal(priceRecipe([{productId:'flower-a',quantity:10},{productId:'pot-upgrade',quantity:1}],recipe,d).total,2300000);
 assert.equal(priceRecipe([{productId:'flower-cheap',quantity:10},{productId:'pot',quantity:1}],recipe,d).total,1800000);
 assert.equal(priceRecipe([...items].reverse(),recipe,d).recipePricing!.modified,false);
 const normal=priceRecipe(items,{...recipe,salePrice:null},d);assert.equal(normal.total,2500000);assert.equal(normal.recipePricing,undefined);
 assert.equal(priceRecipe(items,undefined,d).total,2500000);
 assert.equal(priceRecipe(items,{...recipe,salePrice:0},d).total,0);
 assert.equal(recipe.salePrice,2000000);assert.deepEqual(recipe.items,items);
});

test('Chênh lệch gồm công, làm tròn, đế bắt buộc; giá mẫu không bị làm tròn lại',()=>{
 const withLabor={...d,settings:{...settings,laborPerBranch:25000}};
 assert.equal(priceRecipe([{productId:'flower-a',quantity:11},{productId:'pot',quantity:1}],recipe,withLabor).total,2225000);
 const rules:PotBaseRule[]=[{potId:'pot',baseId:'base-included',pricing:'included'},{potId:'pot-upgrade',baseId:'base-extra',pricing:'separate'}];
 const changed=priceRecipe([{productId:'flower-a',quantity:10},{productId:'pot-upgrade',quantity:1}],recipe,{...d,baseRules:rules});
 assert.equal(changed.total,2500000);assert.equal(changed.items.filter(i=>i.automatic).length,1);assert.equal(changed.items.find(i=>i.automatic)!.lineTotal,200000);
 const rounded={...d,settings:{...settings,round:10000,laborPerBranch:3333}};
 assert.equal(priceRecipe(items,{...recipe,salePrice:1999999},rounded).total,1999999);
 const goi={...recipe,laborMode:'goi' as const};
 assert.equal(priceRecipe([{productId:'flower-a',quantity:11},{productId:'pot',quantity:1}],goi,{...d,settings:{...settings,laborPackage:100000,laborPerBranch:999999}}).total,2200000);
});

test('Giới hạn mẫu được kiểm tra tại server; không ép giá âm về 0 để nhận đơn',()=>{
 const bounded={...recipe,customization:{allowedGroups:['lan' as const],minBranches:8,maxBranches:12,minPrice:1900000}};
 assert.throws(()=>priceRecipe([{productId:'flower-a',quantity:10},{productId:'pot-upgrade',quantity:1}],bounded,d),/giữ nguyên chậu/);
 assert.throws(()=>priceRecipe([{productId:'flower-a',quantity:7},{productId:'pot',quantity:1}],bounded,d),/ít nhất 8/);
 assert.throws(()=>priceRecipe([{productId:'flower-a',quantity:13},{productId:'pot',quantity:1}],bounded,d),/tối đa 12/);
 assert.throws(()=>priceRecipe([{productId:'flower-cheap',quantity:10},{productId:'pot',quantity:1}],bounded,d),/thấp hơn mức tối thiểu/);
 assert.throws(()=>priceRecipe(items,{...bounded,customization:{...bounded.customization,minPrice:2000001}},d),/không được cao hơn/);
 assert.throws(()=>priceRecipe([{productId:'pot',quantity:1}],{...recipe,salePrice:1},d),/ít nhất một cành hoa chính/);
 assert.throws(()=>priceRecipe([{productId:'flower-a',quantity:10}],recipe,d),/chọn một chậu/);
 assert.equal(priceRecipe(items,{...bounded,customization:{...bounded.customization,allowedGroups:[]}},d).total,2000000);
});

test('Giá mẫu, ảnh, quy tắc được lưu/audit; quote → order cùng giá và snapshot không đổi khi sửa mẫu',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'orchid-recipe-'));process.env.SHOP_DB_DIR=dir;process.env.ADMIN_INITIAL_PASSWORD='1111';
 t.after(async()=>{await closeDatabase();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('orchid-recipe-'))await rm(dir,{recursive:true,force:true});});
 const save=async(kind:string,value:unknown)=>shop.saveCatalog({kind,value,revision:(await shop.internal()).settings.revision});
 await save('settings',settings);
 for(const p of products)await save('product',p);
 const saved={...recipe,image:'https://drive.google.com/file/d/recipe-photo-test/view',customization:{allowedGroups:['lan','chau','go','decor'],minBranches:8,maxBranches:12,minPrice:1500000}};
 await save('recipe',saved);
 const catalog=await shop.publicCatalog(),publicRecipe=catalog.recipes.find(r=>r.id===recipe.id)!;
 assert.equal(publicRecipe.price,2000000);assert.equal(publicRecipe.pricingMode,'bundle');assert.ok(publicRecipe.image.includes('thumbnail?id=recipe-photo-test'));
 assert.equal('salePrice' in publicRecipe,false);assert.equal('laborMode' in publicRecipe,false);
 const quote=await shop.createQuote({items:[{productId:'flower-b',quantity:10},{productId:'pot',quantity:1}],recipeId:recipe.id,revision:catalog.shop.revision,salePrice:1,adjustment:-999999} as never);
 assert.equal(quote.total,2000000);assert.equal(quote.recipePricing!.adjustment,0);
 const input={quoteId:quote.id,idempotencyKey:'bundle-order',name:'Khách mẫu',phone:'0901234567',recipient:'Người nhận',address:'Địa chỉ thử',date:new Date(Date.now()+86400000).toISOString().slice(0,10)};
 const result=await shop.createOrder(input);assert.deepEqual(await shop.createOrder(input),result);
 const tracked=await shop.publicOrder(result.token);assert.equal(tracked!.quote.total,2000000);assert.deepEqual(tracked!.quote.recipePricing,quote.recipePricing);
 const stored=(await(await database()).query<{pricing_snapshot:any}>('SELECT pricing_snapshot FROM orders WHERE access_token=$1',[result.token])).rows[0].pricing_snapshot;
 assert.equal(stored.formulaTotal,2500000);assert.equal(stored.recipe.snapshot.salePrice,2000000);assert.equal(stored.recipe.snapshot.image,publicRecipe.image);
 for(const secret of ['componentCost','laborCost','baselineFormulaTotal','formulaTotal','markup','calculation'])assert.equal(JSON.stringify(tracked).includes('"'+secret+'"'),false);
 const stale=await shop.createQuote({items,recipeId:recipe.id,revision:(await shop.internal()).settings.revision});
 await save('recipe',{...saved,name:'Tên mới',salePrice:2100000});
 await assert.rejects(()=>shop.createOrder({...input,idempotencyKey:'stale',quoteId:stale.id}),/Bảng giá đã thay đổi/);
 assert.deepEqual((await shop.publicOrder(result.token))!.quote,tracked!.quote);
 const history=await shop.auditHistory({entity:'recipe',search:recipe.id});
 assert.ok(history.items.some((r:any)=>r.changes.some((c:any)=>c.field==='salePrice'&&c.before===2000000&&c.after===2100000)));
 await assert.rejects(()=>save('recipe',{...saved,salePrice:-1}));
 await assert.rejects(()=>save('recipe',{...saved,customization:{allowedGroups:['bad']}}));
 await assert.rejects(()=>save('recipe',{...saved,customization:{allowedGroups:['lan'],minBranches:12,maxBranches:8}}));
 await save('product',{...products[0],price:250000});
 assert.equal((await shop.publicCatalog()).recipes.find(r=>r.id===recipe.id)!.price,2100000);
 await closeDatabase();assert.equal((await shop.internal()).recipes.find(r=>r.id===recipe.id)!.salePrice,2100000);
});
