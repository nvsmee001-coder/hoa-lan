'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {once}=require('node:events');
const {createApp}=require('../server');
const {validate}=require('../content-store');
const P=require('../pricing');
const catalog=require('../catalog.seed.json');
const guides=require('../guides.seed.json');
const templates=require('../templates.seed.json');
const copy=x=>JSON.parse(JSON.stringify(x));

test('Nội dung khởi tạo và công thức mẫu chậu dùng bảng giá hiện tại',()=>{
  assert.equal(validate('guides',guides).length,12);
  assert.equal(validate('templates',templates,catalog).length,5);
  for(const t of templates.items){
    const q=P.blank(catalog.settings);q.cong.mode=t.laborMode;
    for(const l of t.lines){const p=catalog.products.find(p=>p.id===l.productId);q.lines[p.f].push({lid:p.id,qty:l.qty});}
    const first=P.quoteFromCatalog(q,catalog),changed=copy(catalog);changed.products.find(p=>p.f==='lan'&&q.lines.lan.some(l=>l.lid===p.id)).price+=100000;
    assert.ok(P.quoteFromCatalog(q,changed).sell>first.sell);assert.equal(t.verified,false);
  }
});
test('Kiểm tra nguồn, nội dung, định mức, sản phẩm xóa và bản nháp',()=>{
  let input=copy(guides);input.items[0].sources=['javascript:alert(1)'];assert.throws(()=>validate('guides',input));
  input=copy(guides);input.items[0].body=' ';assert.throws(()=>validate('guides',input));
  input=copy(guides);input.items[0].img='data:image/png;base64,AA';assert.throws(()=>validate('guides',input));
  let t=copy(templates);t.items[0].lines.push(t.items[0].lines[0]);assert.throws(()=>validate('templates',t,catalog));
  t=copy(templates);t.items[0].lines[0].qty=1.5;assert.throws(()=>validate('templates',t,catalog));
  t=copy(templates);t.items[0].lines.find(l=>l.productId==='s6').required=false;assert.throws(()=>validate('templates',t,catalog));
  t=copy(templates);t.items[0].lines[0].productId='deleted';assert.throws(()=>validate('templates',t,catalog));
  t.items[0].status='draft';assert.doesNotThrow(()=>validate('templates',t,catalog));
});
test('API nội dung riêng: phân quyền, nháp, xung đột, lưu bền và hỏng file độc lập',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'lan-content-test-'));let server;
  async function start(){server=await createApp({dataDir:dir});server.listen(0,'127.0.0.1');await once(server,'listening');return 'http://127.0.0.1:'+server.address().port;}
  async function stop(){if(server?.listening){const done=once(server,'close');server.close();server.closeAllConnections();await done;}}
  t.after(async()=>{await stop();for(const name of await fs.readdir(dir))await fs.unlink(path.join(dir,name));await fs.rmdir(dir);});
  let base=await start(),cookie='';
  const request=async(url,method='GET',data)=>{
    const response=await fetch(base+url,{method,headers:{'Content-Type':'application/json',Cookie:cookie},body:data===undefined?undefined:JSON.stringify(data)});return {status:response.status,data:await response.json()};
  };
  assert.equal((await fs.readdir(dir)).includes('guides.json'),false,'Không tải nội dung lúc khởi động bộ tính');
  const beforeCatalog=(await request('/api/catalog')).data,beforeQuotes=(await request('/api/quotes')).data;
  assert.equal((await request('/api/admin/guides')).status,401);
  assert.equal((await request('/api/admin/templates','PUT',templates)).status,401);
  assert.equal((await request('/api/guides')).data.items.length,12);
  assert.equal((await request('/api/templates')).data.items.length,5);
  const login=await fetch(base+'/api/admin/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"password":"1111"}'});cookie=login.headers.get('set-cookie').split(';')[0];
  const editing=(await request('/api/admin/guides')).data;editing.items[0].body='Hướng dẫn do admin sửa. <script>plain text</script>';
  editing.items[1].status='draft';
  const saved=await request('/api/admin/guides','PUT',editing);assert.equal(saved.status,200);assert.equal(saved.data.revision,2);assert.ok(saved.data.items[0].updatedAt>0);assert.equal(saved.data.items[2].updatedAt,0);
  assert.equal((await request('/api/guides')).data.items.length,11);
  assert.equal((await request('/api/admin/guides')).data.items.length,12);
  assert.equal((await request('/api/admin/guides','PUT',editing)).status,409);
  const recipe=(await request('/api/admin/templates')).data;recipe.items[0].steps='Hướng dẫn riêng do vựa sửa.';recipe.items[0].verified=true;
  assert.equal((await request('/api/admin/templates','PUT',recipe)).status,200);
  assert.deepEqual((await request('/api/catalog')).data,beforeCatalog);
  assert.deepEqual((await request('/api/quotes')).data,beforeQuotes);
  for(const url of ['/resources.js','/resources.css'])assert.equal((await fetch(base+url)).status,200);
  for(const url of ['/data/guides.json','/data/templates.json','/guides.seed.json','/templates.seed.json','/content-store.js'])assert.equal((await fetch(base+url)).status,404);
  await stop();base=await start();cookie='';
  assert.equal((await request('/api/guides')).data.items[0].body,editing.items[0].body);
  assert.equal((await request('/api/templates')).data.items[0].steps,recipe.items[0].steps);
  await stop();await fs.writeFile(path.join(dir,'guides.json'),'broken JSON');base=await start();
  assert.equal((await request('/api/guides')).status,503);
  assert.equal((await request('/api/templates')).status,200);
  assert.deepEqual((await request('/api/catalog')).data,beforeCatalog);
  const q=P.blank(beforeCatalog.settings);q.lines.lan=[{lid:'s1',qty:1}];
  assert.equal((await request('/api/quotes','POST',{...q,revision:beforeCatalog.revision})).status,201,'Vẫn lưu báo giá khi hướng dẫn lỗi');
  await fs.writeFile(path.join(dir,'guides.json'),JSON.stringify(guides));assert.equal((await request('/api/guides')).status,200,'Tải lại được sau khi sửa file');
});
