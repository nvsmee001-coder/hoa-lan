import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {once} from 'node:events';
import {scryptSync} from 'node:crypto';
import {database,closeDatabase} from '../lib/db';
import * as shop from '../lib/shop';
const legacyStore=require('../../postgres-store');
const {createApp}=require('../../server');
const Pricing=require('../../pricing');
const seed=require('../../catalog.seed.json');

test('PostgreSQL chung: nhập một lần, một admin, bảng giá chung và giữ lịch sử/mật khẩu gốc',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'orchid-shared-db-'));let server:any;
 Object.assign(process.env,{DATABASE_URL:'',SHOP_DB_DIR:path.join(dir,'db'),NODE_ENV:'test',ADMIN_INITIAL_PASSWORD:'1111'});await closeDatabase();
 t.after(async()=>{if(server?.listening){const done=once(server,'close');server.close();server.closeAllConnections();await done;}await closeDatabase();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('orchid-shared-db-'))await rm(dir,{recursive:true,force:true});});
 const db=await database(),legacy=structuredClone(seed);legacy.products[0].price=234567;legacy.revision=7;
 const historical={id:'a'.repeat(20),code:'BG-CU',ts:1,sell:777000,cost:500000,lines:{lan:[{lid:'s1',qty:2,unit:'cây',price:200000}],chau:[],tt:[],go:[]},cong:{mode:'canh',price:30000},markup:30,round:10000};
 const salt='c'.repeat(32),admin={salt,hash:scryptSync('old-admin-pass',salt,64).toString('hex')};
 for(const [name,data]of [['catalog.json',legacy],['quotes.json',[historical]],['admin.json',admin]])await writeFile(path.join(dir,name as string),JSON.stringify(data));
 assert.equal((await legacyStore.importLegacy({db,dataDir:dir})).imported,true);
 const afterImport=await shop.internal();assert.equal(afterImport.products.find(p=>p.id==='s1')!.price,234567);assert.equal(afterImport.products.find(p=>p.id==='s1')!.unit,'cành');assert.equal(afterImport.settings.revision,9);
 const adapter=await legacyStore.open({db});server=await createApp({dataDir:dir,store:adapter});server.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;let cookie='';
 async function request(route:string,method='GET',value?:any){const response=await fetch(base+route,{method,headers:{'Content-Type':'application/json',Cookie:cookie},body:value===undefined?undefined:JSON.stringify(value)});return {response,data:await response.json()};}
 const login=await request('/api/admin/login','POST',{password:'old-admin-pass'});assert.equal(login.response.status,410);assert.equal((await request('/api/admin/session')).data.authenticated,false);assert.equal(adapter.centralAdmin,true);
 const redirect=await fetch(base+'/quan-tri',{redirect:'manual'});assert.equal(redirect.status,302);assert.equal(redirect.headers.get('location'),'https://dathoa.smee.vn/quan-tri');
 assert.deepEqual((await request('/api/quotes')).data,[historical]);assert.ok((await request('/api/guides')).data.items.length);
 let catalog=(await request('/api/catalog')).data;assert.equal(catalog.sharedDatabase,true);catalog.products.find((p:any)=>p.id==='s1').price=300000;
 assert.equal((await request('/api/admin/catalog','PUT',catalog)).response.status,410);
 let first=await shop.internal();await shop.saveCatalog({kind:'product',revision:first.settings.revision,value:{...first.products.find(p=>p.id==='s1'),price:300000}});assert.equal((await shop.publicCatalog()).products.find(p=>p.id==='s1')!.unitPrice,390000);
 await assert.rejects(()=>shop.saveCatalog({kind:'product',revision:first.settings.revision,value:{...first.products[0]}}),/Dữ liệu vừa được sửa/);
 let d=await shop.internal();await shop.saveCatalog({kind:'product',revision:d.settings.revision,value:{...d.products.find(p=>p.id==='s1'),name:'Hoa chung đã sửa',price:310000}});
 catalog=(await request('/api/catalog')).data;assert.equal(catalog.products.find((p:any)=>p.id==='s1').price,310000);assert.equal(catalog.products.find((p:any)=>p.id==='s1').name,'Hoa chung đã sửa');
 async function save(value:any){const current=await shop.internal();await shop.saveCatalog({kind:'product',revision:current.settings.revision,value});}
 await save({id:'shared-base',f:'base',name:'Đế thử',price:50000,unit:'cái',active:true,img:''});
 await save({id:'shared-decor',f:'decor',decorKind:'bamboo',name:'Trúc thử',price:40000,unit:'cây',active:true,img:''});
 for(const pricing of ['included','separate']){
  d=await shop.internal();await save({...d.products.find(p=>p.id==='s6'),baseRule:{baseId:'shared-base',pricing}});
  catalog=(await request('/api/catalog')).data;const q=Pricing.blank(catalog.settings);q.lines.lan=[{lid:'s1',qty:2}];q.lines.chau=[{lid:'s6',qty:1}];q.lines.decor=[{lid:'shared-decor',qty:1}];
  const internal=await request('/api/quotes','POST',{...q,revision:catalog.revision});assert.equal(internal.response.status,201);assert.equal(internal.data.lines.base.length,1);assert.equal(internal.data.lines.base[0].price,pricing==='included'?0:50000);
  const customer=await shop.createQuote({revision:catalog.revision,items:[{productId:'s1',quantity:2},{productId:'s6',quantity:1},{productId:'shared-decor',quantity:1}]});assert.equal(customer.total,internal.data.sell);
  const repeat=Pricing.quoteFromCatalog(internal.data,catalog);assert.equal(repeat.lines.base.length,1);assert.equal(repeat.sell,customer.total);
 }
 catalog=(await request('/api/catalog')).data;const currentSettings=(await shop.internal()).settings;catalog.settings.markup=42;
 assert.equal((await request('/api/admin/catalog','PUT',catalog)).response.status,410);await shop.saveCatalog({kind:'settings',revision:catalog.revision,value:{...currentSettings,markup:42}});d=await shop.internal();assert.equal(d.settings.markup,42);assert.deepEqual(d.settings.paymentMethods,currentSettings.paymentMethods);
 const history:any=await shop.auditHistory({entity:'product'});assert.ok(history.items.some((r:any)=>r.actor==='Admin'&&r.changes.some((c:any)=>c.field==='price')));
 assert.equal((await legacyStore.importLegacy({db,dataDir:dir})).alreadyImported,true);
 assert.deepEqual((await request('/api/quotes')).data.find((q:any)=>q.id===historical.id),historical);
 assert.equal(JSON.parse(await readFile(path.join(dir,'catalog.json'),'utf8')).products[0].price,234567);
 const oldTemplates=(await request('/api/templates')).data;const required=oldTemplates.items[0].lines[0].productId;d=await shop.internal();const deletedRequired=await shop.deleteCatalog({kind:'product',id:required,revision:d.settings.revision});assert.ok(deletedRequired.affectedRecipes.length>0);assert.equal((await request('/api/catalog')).data.products.some((p:any)=>p.id===required),false);assert.equal((await request('/api/templates')).data.items.some((r:any)=>r.id===oldTemplates.items[0].id),false);assert.deepEqual((await request('/api/quotes')).data.find((q:any)=>q.id===historical.id),historical);
 assert.equal((await request('/api/admin/password','PUT',{currentPassword:'old-admin-pass',newPassword:'internal-new-pass'})).response.status,410);assert.ok(await shop.login('1111'));assert.deepEqual(await adapter.read('admin.json'),admin);
});
