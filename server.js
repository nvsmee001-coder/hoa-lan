'use strict';
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const {randomBytes, scryptSync, timingSafeEqual} = require('node:crypto');
const Pricing = require('./pricing');
const Vouchers = require('./hoa-lan-shop/lib/shared/vouchers.cjs');

function passwordRecord(password) {
  const salt = randomBytes(16).toString('hex');
  return {salt, hash:scryptSync(password, salt, 64).toString('hex')};
}
function passwordMatches(password, record) {
  return typeof password === 'string' && password.length <= 200 && timingSafeEqual(scryptSync(password, record.salt, 64), Buffer.from(record.hash,'hex'));
}
async function createApp({dataDir = process.env.DATA_DIR || path.join(__dirname,'data'),store} = {}) {
  const storage=store||(process.env.DATABASE_URL?await require('./postgres-store').open():null);
  if(!storage)await fs.mkdir(dataDir, {recursive:true});
  const read = async name => storage?storage.read(name):JSON.parse(await fs.readFile(path.join(dataDir,name),'utf8'));
  const write = async (name, value) => {
    if(storage)return storage.write(name,value);
    const file = path.join(dataDir,name), tmp = file + '.tmp';
    await fs.writeFile(tmp, JSON.stringify(value,null,2)+'\n', {mode:0o600});
    await fs.rename(tmp,file);
  };
  const init = async (name, fallback) => {
    try { return await read(name); } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      const value = await fallback(); await write(name,value); return value;
    }
  };
  let catalog = await init('catalog.json', async()=>JSON.parse(await fs.readFile(path.join(__dirname,'catalog.seed.json'),'utf8')));
  Pricing.validateCatalog(catalog);
  let quotes = await init('quotes.json', async()=>[]);
  if (!Array.isArray(quotes)) throw new Error('quotes.json phải là danh sách báo giá.');
  let admin = await init('admin.json', async()=>passwordRecord('1111'));
  const sessions = new Map();
  const contentStores={};
  function contentStore(kind){
    if(!contentStores[kind])contentStores[kind]=require('./content-store').open(kind,dataDir,storage).catch(()=>{
      delete contentStores[kind];throw Object.assign(new Error('Không đọc được '+kind+'.json. Hãy kiểm tra file nội dung trên VPS; bảng giá và báo giá vẫn dùng riêng.'),{status:503});
    });
    return contentStores[kind];
  }
  let pending = Promise.resolve();
  const mutate = fn => {
    const next = pending.then(fn); pending = next.catch(()=>{}); return next;
  };
  const json = (res,status,value,headers={}) => {
    res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});
    res.end(JSON.stringify(value));
  };
  const error = (message, status=400) => Object.assign(new Error(message), {status});
  const body = async req => {
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) throw error('Cần gửi dữ liệu JSON.',415);
    const chunks=[]; let size=0;
    for await (const chunk of req) {size+=chunk.length;if(size>2*1024*1024)throw error('Dữ liệu quá lớn.',413);chunks.push(chunk);}
    let value;try { value=JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw error('JSON không hợp lệ.'); }
    if(!value||typeof value!=='object'||Array.isArray(value))throw error('Cần gửi một đối tượng JSON.');return value;
  };
  const sessionId = req => /(?:^|;\s*)lan_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1];
  const authorized = req => {
    const id=sessionId(req), expiry=sessions.get(id);
    if (!expiry || expiry < Date.now()) {sessions.delete(id);return false;} return true;
  };
  const cookie = (req, id, maxAge) => `lan_session=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${req.socket.encrypted || req.headers['x-forwarded-proto']==='https'?'; Secure':''}`;
  const server = http.createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','SAMEORIGIN');
    try {
      const url=new URL(req.url,'http://localhost'), route=url.pathname;
      if(storage?.centralAdmin&&['/admin','/quan-tri'].includes(route)){res.writeHead(302,{Location:(process.env.SHOP_ORIGIN||'https://dathoa.smee.vn')+'/quan-tri'});return res.end();}
      if (route.startsWith('/api/')) {
        if(storage?.centralAdmin&&route.startsWith('/api/admin/')){
          const adminUrl=(process.env.SHOP_ORIGIN||'https://dathoa.smee.vn')+'/quan-tri';
          return json(res,route==='/api/admin/session'&&req.method==='GET'?200:410,route==='/api/admin/session'&&req.method==='GET'?{authenticated:false,centralized:true,adminUrl}:{error:'Quản trị đã chuyển sang '+adminUrl,adminUrl});
        }
        if(storage)catalog=await storage.read('catalog.json');
        if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}` && req.headers.origin !== `https://${req.headers.host}`) throw error('Nguồn yêu cầu không hợp lệ.',403);
        if (req.method==='GET' && route==='/api/catalog') return json(res,200,catalog);
        if (req.method==='GET' && route==='/api/quotes') return json(res,200,storage?await storage.read('quotes.json'):quotes);
        if (req.method==='GET' && route==='/api/vouchers/lookup') {
          const qParam = url.searchParams.get('q') || '';
          const statusParam = url.searchParams.get('status') || 'all';
          if (storage?.lookupVouchers) return json(res,200,await storage.lookupVouchers({q:qParam,status:statusParam}));
          let list=[];try{list=JSON.parse(await fs.readFile(path.join(dataDir,'vouchers.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
          const normalized=(Array.isArray(list)?list:[]).map(v=>({...v,effectiveStatus:Vouchers.effectiveVoucherStatus(v)}));
          const counts={all:normalized.length,unused:normalized.filter(v=>v.effectiveStatus==='unused').length,used:normalized.filter(v=>v.effectiveStatus==='used').length,expired:normalized.filter(v=>v.effectiveStatus==='expired').length};
          if(!Vouchers.hasValidLookupQuery(qParam))return json(res,200,{items:[],total:0,queryRequired:true,minQueryLength:3,counts});
          const matched=normalized.filter(v=>Vouchers.matchesVoucherLookup(v,qParam,statusParam));
          const items=matched.slice(0,25);
          return json(res,200,{items,total:matched.length,truncated:matched.length>items.length,queryRequired:false,minQueryLength:3,counts});
        }
        const publicContent=/^\/api\/(guides|templates)$/.exec(route);
        if(req.method==='GET'&&publicContent)return json(res,200,await(await contentStore(publicContent[1])).get());
        if (req.method==='GET' && route==='/api/admin/session') return json(res,200,{authenticated:authorized(req)});
        if (req.method==='POST' && route==='/api/admin/login') {
          const input=await body(req);
          if (!passwordMatches(input.password,admin)) throw error('Mật khẩu chưa đúng.',401);
          for (const [id, expiry] of sessions) if (expiry<Date.now()) sessions.delete(id);
          const id=randomBytes(32).toString('hex'); sessions.set(id,Date.now()+12*3600000);
          return json(res,200,{ok:true},{'Set-Cookie':cookie(req,id,12*3600)});
        }
        if (req.method==='POST' && route==='/api/admin/logout') {
          sessions.delete(sessionId(req));return json(res,200,{ok:true},{'Set-Cookie':cookie(req,'',0)});
        }
        if (req.method==='POST' && route==='/api/quotes') {
          const input=await body(req);
          if(storage)return json(res,201,await storage.createQuote(input));
          const quote=await mutate(async()=>{
            if (input.revision !== catalog.revision) throw error('Bảng giá đã thay đổi. Bấm Cập nhật bảng giá rồi kiểm tra lại trước khi lưu.',409);
            const result=Pricing.quoteFromCatalog(input,catalog);
            if(result.cost<=0)throw error('Chưa có hạng mục nào có giá để lưu.');
            let appliedVoucher=null;
            const voucherCode=typeof input.voucherCode==='string'?input.voucherCode.trim().toUpperCase():'';
            if(voucherCode){
              let vList=[];try{vList=JSON.parse(await fs.readFile(path.join(dataDir,'vouchers.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
              const found=(Array.isArray(vList)?vList:[]).find(v=>String(v.code||'').toUpperCase()===voucherCode);
              if(!found)throw error('Không tìm thấy mã voucher “'+voucherCode+'” đã cấp cho khách hàng.',404);
              const v={...found,effectiveStatus:Vouchers.effectiveVoucherStatus(found)};
              const vCalc=Vouchers.calculateVoucherDiscount(v,{min:result.sellMin??result.sell,max:result.sellMax??result.sell},{chosenDiscount:input.voucherAppliedDiscount,chosenPercent:input.voucherAppliedPercent});
              if(!vCalc.eligible)throw error(vCalc.reason||'Voucher chưa đủ điều kiện áp dụng cho báo giá này.',400);
              appliedVoucher={
                code:v.code,voucherTypeId:v.voucherTypeId||'',voucherTypeName:v.voucherTypeName||'',programName:v.programName||'',
                discountKind:Vouchers.normalizeDiscountKind(v.discountKind),discountKindLabel:Vouchers.voucherDiscountKinds[Vouchers.normalizeDiscountKind(v.discountKind)],
                customerName:v.customerName||'',customerPhone:v.customerPhone||'',customerOrg:v.customerOrg||'',
                benefitSummary:v.benefitSummary||Vouchers.formatBenefitSummary(v),orderRangeText:v.orderRangeText||Vouchers.formatOrderRange(v.minOrderAmount,v.maxOrderAmount),
                description:v.description||'',comboBenefit:v.comboBenefit||'',
                discountMin:vCalc.discountMin,discountMax:vCalc.discountMax,sellBeforeMin:vCalc.orderMin,sellBeforeMax:vCalc.orderMax,
                finalSellMin:vCalc.finalMin,finalSellMax:vCalc.finalMax,isGiftOnly:vCalc.isGiftOnly
              };
            }
            const now=Date.now(),id=randomBytes(10).toString('hex');
            const h={...result,...(appliedVoucher?{voucher:appliedVoucher}:{}),id,code:`BG-${new Date(now).toISOString().slice(0,10).replace(/-/g,'')}-${id.slice(0,6).toUpperCase()}`,ts:now,catalogRevision:catalog.revision};
            const next=[h,...quotes]; await write('quotes.json',next);quotes=next;return h;
          });
          return json(res,201,quote);
        }
        if (route.startsWith('/api/admin/') && !authorized(req)) throw error('Hãy đăng nhập admin.',401);
        const adminContent=/^\/api\/admin\/(guides|templates)$/.exec(route);
        if(adminContent&&req.method==='GET')return json(res,200,await(await contentStore(adminContent[1])).get(true));
        if(adminContent&&req.method==='PUT'){
          const input=await body(req),store=await contentStore(adminContent[1]);
          return json(res,200,await mutate(()=>store.update(input,catalog)));
        }
        if(req.method==='PUT' && route==='/api/admin/catalog') {
          const input=await body(req);
          if(storage)return json(res,200,await storage.updateCatalog(input));
          const result=await mutate(async()=>{
            if(input.revision!==catalog.revision)throw error('Danh mục đã được cập nhật ở cửa sổ khác. Tải lại dữ liệu trước khi sửa tiếp.',409);
            const next={...Pricing.validateCatalog(input),revision:catalog.revision+1,updatedAt:Date.now()};
            await write('catalog.json',next);catalog=next;return next;
          });
          return json(res,200,result);
        }
        if(req.method==='PUT' && route==='/api/admin/password') {
          const input=await body(req);
          await mutate(async()=>{
            if(!passwordMatches(input.currentPassword,admin))throw error('Mật khẩu hiện tại chưa đúng.');
            if(typeof input.newPassword!=='string'||input.newPassword.length<4||input.newPassword.length>200)throw error('Mật khẩu mới cần từ 4 đến 200 ký tự.');
            const next=passwordRecord(input.newPassword);await write('admin.json',next);admin=next;
            const current=sessionId(req);for(const id of sessions.keys())if(id!==current)sessions.delete(id);
          });
          return json(res,200,{ok:true});
        }
        if(req.method==='DELETE' && /^\/api\/admin\/quotes\/[a-f0-9]{20}$/.test(route)) {
          const id=route.split('/').pop();
          if(storage){await storage.deleteQuote(id);return json(res,200,{ok:true});}
          await mutate(async()=>{const next=quotes.filter(q=>q.id!==id);await write('quotes.json',next);quotes=next;});
          return json(res,200,{ok:true});
        }
        throw error('Không tìm thấy API.',404);
      }
      // Chỉ phục vụ tài nguyên công khai; thư mục JSON không có đường dẫn web.
      const files={'/':'index.html','/index.html':'index.html','/app.js':'app.js','/pricing.js':'pricing.js','/pricing-tables.js':'hoa-lan-shop/lib/shared/pricing-tables.cjs','/product-selling.js':'hoa-lan-shop/lib/shared/product-selling.cjs','/selection-guidance.js':'hoa-lan-shop/lib/shared/selection-guidance.cjs','/images.js':'hoa-lan-shop/lib/shared/images.cjs','/recipe-price.js':'hoa-lan-shop/lib/shared/recipe-adjustment.cjs','/vouchers.js':'hoa-lan-shop/lib/shared/vouchers.cjs','/excel-export.js':'excel-export.js','/exceljs.min.js':'exceljs.min.js','/resources.js':'resources.js','/resources.css':'resources.css'};
      if(!['GET','HEAD'].includes(req.method)||!files[route])throw error('Không tìm thấy trang.',404);
      const buffer=await fs.readFile(path.join(__dirname,files[route]));
      res.writeHead(200,{'Content-Type':route.endsWith('.js')?'text/javascript; charset=utf-8':route.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Length':buffer.length});
      res.end(req.method==='HEAD'?undefined:buffer);
    } catch(e) {
      const status=e.status || (e.code || e.name==='TypeError'?500:400);
      if(status===500)console.error(e);
      json(res,status,{error:status===500?(storage?'Không đọc/ghi được PostgreSQL chung. Kiểm tra kết nối database.':'Không đọc/ghi được dữ liệu trên VPS. Hãy kiểm tra quyền thư mục data.'):e.message});
    }
  });
  if(storage)server.once('close',()=>storage.close().catch(console.error));
  return server;
}
if(require.main===module)createApp().then(server=>{
  const port=Number(process.env.PORT)||3000,host=process.env.HOST||'127.0.0.1';
  server.listen(port,host,()=>console.log(`Tính giá chậu lan: http://${host}:${port}`));
}).catch(e=>{console.error('Không khởi động được:',e.message);process.exitCode=1;});
module.exports={createApp};
