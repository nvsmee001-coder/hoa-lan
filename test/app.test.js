'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {once}=require('node:events');
const {createApp}=require('../server');
const P=require('../pricing');
const seed=require('../catalog.seed.json');
const copy=x=>JSON.parse(JSON.stringify(x));
function quote(catalog=seed){const q=P.blank(catalog.settings);q.lines.lan=[{lid:'s1',qty:2},{lid:'s2',qty:1}];q.lines.chau=[{lid:'s6',qty:1}];q.lines.tt=[{lid:'s10',qty:1},{lid:'s11',qty:1},{lid:'s14',qty:1}];q.lines.go=[{lid:'s15',qty:1}];return {...q,revision:catalog.revision};}

test('Công thức, công trọn gói, làm tròn và dữ liệu chuẩn từ danh mục',()=>{
  const input=quote();input.lines.lan[0].price=1;input.markup=0;
  const result=P.quoteFromCatalog(input,seed);
  assert.equal(result.cost,1210000);assert.equal(result.sell,1580000);assert.equal(result.profit,370000);assert.equal(result.congQty,3);assert.equal(result.markup,30);
  input.cong.mode='goi';assert.equal(P.quoteFromCatalog(input,seed).sub.cong,150000);
  const noRound=copy(seed);noRound.settings.round=0;assert.equal(P.quoteFromCatalog(quote(),noRound).sell,1573000);
});
test('Chặn số cây lẻ, số âm, số không hữu hạn và sản phẩm ẩn',()=>{
  const q=quote();q.lines.lan[0].qty=1.5;assert.throws(()=>P.quoteFromCatalog(q,seed));
  for(const qty of [-1,Infinity,NaN,0,'2']){q.lines.lan[0].qty=qty;assert.throws(()=>P.quoteFromCatalog(q,seed));}
  q.lines.lan[0].qty=2;const c=copy(seed);c.products[0].active=false;assert.throws(()=>P.quoteFromCatalog(q,c));
  q.lines.lan.push({lid:'s1',qty:2});assert.throws(()=>P.quoteFromCatalog(q,seed));
});
test('Link ảnh trực tiếp và Google Drive; từ chối ảnh nhúng, javascript và metadata sai',()=>{
  assert.equal(P.imageUrl('https://i.postimg.cc/example/flower.jpg'),'https://i.postimg.cc/example/flower.jpg');
  assert.equal(P.imageUrl('https://drive.google.com/file/d/abc_123/view?usp=sharing'),'https://drive.google.com/thumbnail?id=abc_123&sz=w1000');
  assert.equal(P.imageUrl('https://drive.google.com/open?id=abc_123'),'https://drive.google.com/thumbnail?id=abc_123&sz=w1000');
  for(const url of ['javascript:alert(1)','data:image/png;base64,AA','file:///tmp/a.jpg','ftp://example.com/a.jpg'])assert.throws(()=>P.imageUrl(url));
  for(const price of [-1,1.5,'200000',Infinity]){const c=copy(seed);c.products[0].price=price;assert.throws(()=>P.validateCatalog(c));}
  const c=copy(seed);c.products.push(c.products[0]);assert.throws(()=>P.validateCatalog(c));
  const noId=copy(seed);delete noId.products[0].id;assert.throws(()=>P.validateCatalog(noId));
});
test('API: đăng nhập, phân quyền, JSON dùng chung, giá cũ, mật khẩu và khởi động lại',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'lan-api-test-'));
  let server;
  async function start(){server=await createApp({dataDir:dir});server.listen(0,'127.0.0.1');await once(server,'listening');return 'http://127.0.0.1:'+server.address().port;}
  async function stop(){if(server?.listening){const closing=once(server,'close');server.close();server.closeAllConnections();await closing;}}
  t.after(async()=>{await stop();for(const file of await fs.readdir(dir))await fs.unlink(path.join(dir,file));await fs.rmdir(dir);});
  let base=await start();let cookie='';
  const request=async(route,method='GET',value,auth=true)=>{
    const response=await fetch(base+route,{method,headers:{'Content-Type':'application/json',...(auth&&cookie?{Cookie:cookie}:{})},body:value===undefined?undefined:JSON.stringify(value)});
    const data=await response.json();return {response,data};
  };
  assert.equal((await request('/api/admin/session')).data.authenticated,false);
  assert.equal((await request('/api/admin/catalog','PUT',seed)).response.status,401);
  assert.equal((await request('/api/admin/login','POST',{password:'wrong'})).response.status,401);
  assert.equal((await request('/api/admin/login','POST',null)).response.status,400);
  const login=await request('/api/admin/login','POST',{password:'1111'});assert.equal(login.response.status,200);
  cookie=login.response.headers.get('set-cookie').split(';')[0];assert.match(login.response.headers.get('set-cookie'),/HttpOnly/);
  assert.equal((await request('/api/admin/session')).data.authenticated,true);
  let c=(await request('/api/catalog')).data;
  const created=await request('/api/quotes','POST',{...quote(c),markup:0,cost:1,sell:1});assert.equal(created.response.status,201);assert.equal(created.data.sell,1580000);
  const saved=created.data;
  c.products[0].price=230000;c.products[0].img='https://drive.google.com/file/d/photo_1/view';
  const changed=await request('/api/admin/catalog','PUT',c);assert.equal(changed.response.status,200);assert.equal(changed.data.revision,2);assert.match(changed.data.products[0].img,/thumbnail/);
  assert.equal((await request('/api/admin/catalog','PUT',c)).response.status,409);
  assert.equal((await request('/api/quotes','POST',quote(c))).response.status,409);
  c=changed.data;const newer=await request('/api/quotes','POST',quote(c));assert.equal(newer.data.cost,1270000);assert.equal(newer.data.sell,1660000);
  const all=(await request('/api/quotes')).data;assert.equal(all.find(h=>h.id===saved.id).sell,1580000);
  const concurrent=await Promise.all([request('/api/admin/catalog','PUT',c),request('/api/admin/catalog','PUT',c)]);
  assert.deepEqual(concurrent.map(r=>r.response.status).sort(),[200,409]);
  assert.equal((await request('/api/admin/password','PUT',{currentPassword:'bad',newPassword:'2222'})).response.status,400);
  assert.equal((await request('/api/admin/password','PUT',{currentPassword:'1111',newPassword:'2222'})).response.status,200);
  await request('/api/admin/logout','POST',{});assert.equal((await request('/api/admin/session')).data.authenticated,false);
  assert.equal((await request('/api/admin/login','POST',{password:'1111'})).response.status,401);
  assert.equal((await request('/api/admin/login','POST',{password:'2222'})).response.status,200);
  for(const route of ['/data/admin.json','/data/catalog.json','/catalog.seed.json','/server.js','/package.json','/../server.js'])assert.equal((await fetch(base+route)).status,404);
  for(const route of ['/','/app.js','/pricing.js','/excel-export.js','/exceljs.min.js'])assert.equal((await fetch(base+route)).status,200);
  const badOrigin=await fetch(base+'/api/admin/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://elsewhere.example'},body:'{"password":"2222"}'});assert.equal(badOrigin.status,403);
  await stop();base=await start();cookie='';
  assert.equal((await request('/api/catalog')).data.products[0].price,230000);assert.equal((await request('/api/quotes')).data.length,2);
  const relogin=await request('/api/admin/login','POST',{password:'2222'});cookie=relogin.response.headers.get('set-cookie').split(';')[0];
  assert.equal((await request('/api/admin/quotes/'+saved.id,'DELETE')).response.status,200);assert.equal((await request('/api/quotes')).data.length,1);
  const record=JSON.parse(await fs.readFile(path.join(dir,'admin.json'),'utf8'));assert.ok(record.hash);assert.equal(record.password,undefined);
});
