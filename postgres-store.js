'use strict';
// Hai ứng dụng dùng cùng products/settings/pot_base_rules. Dữ liệu nghiệp vụ nội bộ có bảng riêng.
const {randomBytes}=require('node:crypto');
const fs=require('node:fs/promises');
const path=require('node:path');
const Pricing=require('./pricing');
const {productMissingWithBase,recipeMissing}=require('./hoa-lan-shop/lib/shared/catalog-readiness.cjs');
const {normalizeWholesale,normalizeQuickEstimate}=require('./hoa-lan-shop/lib/shared/pricing-tables.cjs');
const {unifyAdminData,staffTemplate}=require('./hoa-lan-shop/lib/shared/admin-migration.cjs');
const {voucherDiscountKinds,normalizeDiscountKind,effectiveVoucherStatus,formatBenefitSummary,formatOrderRange,calculateVoucherDiscount,hasValidLookupQuery,matchesVoucherLookup}=require('./hoa-lan-shop/lib/shared/vouchers.cjs');
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const copy=value=>JSON.parse(JSON.stringify(value));
const ignored=new Set(['revision','updatedAt','sharedUpdatedAt','priceConfirmed','laborConfirmed','reviewed','legacyPricing','legacyItems','salt','hash']);
function changes(before={},after={},prefix=''){
  const out=[];
  for(const key of new Set([...Object.keys(before),...Object.keys(after)])){
    if(ignored.has(key))continue;const a=before[key]??null,b=after[key]??null;if(JSON.stringify(a)===JSON.stringify(b))continue;
    if(a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b))out.push(...changes(a,b,prefix+key+'.'));
    else out.push({field:prefix+key,before:a,after:b});
  }
  return out;
}
async function audit(c,entity,id,name,operation,action,before={},after={}){
  const diff=changes(before,after);if(operation==='update'&&!diff.length)return;
  await c.query('INSERT INTO admin_audit(entity_type,entity_id,entity_name,operation,action,actor,changes) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)',[entity,id,name,operation,action,'Admin nội bộ',JSON.stringify(diff)]);
}
async function catalog(c,lock=false){
  const setting=await c.query('SELECT data FROM settings WHERE id=1'+(lock?' FOR SHARE':'')),s=setting.rows[0].data;
  const products=await c.query("SELECT data FROM products WHERE NOT(data ? 'deletedAt') ORDER BY id"),rules=await c.query('SELECT pot_id,base_id,pricing FROM pot_base_rules ORDER BY pot_id');
  const centralized=(await c.query('SELECT version FROM migrations WHERE version=6')).rows.length>0;
  const baseRules=rules.rows.map(r=>({potId:r.pot_id,baseId:r.base_id,pricing:r.pricing}));
  const allProducts=products.rows.map(r=>r.data),readyProducts=allProducts.filter(p=>!productMissingWithBase(p,allProducts,baseRules).length);
  const recipes=centralized?(await c.query("SELECT data FROM recipes WHERE NOT(data ? 'deletedAt') ORDER BY id")).rows.map(r=>r.data).filter(r=>(r.staffPublished??r.published)&&!recipeMissing(r,allProducts,baseRules).length):[];
  return {revision:s.revision,updatedAt:s.sharedUpdatedAt||0,sharedDatabase:true,centralAdmin:centralized,customerOrigin:process.env.SHOP_ORIGIN||'https://dathoa.smee.vn',products:centralized?readyProducts:allProducts,recipes,settings:{...s,laborPerPlant:s.laborPerBranch,wholesale:normalizeWholesale(s.wholesale),quickEstimate:normalizeQuickEstimate(s.quickEstimate)},baseRules:rules.rows.map(r=>({potId:r.pot_id,baseId:r.base_id,pricing:r.pricing}))};
}
async function open({connectionString=process.env.DATABASE_URL,db,requireImport=true}={}){
  let owned;
  if(!db){const {Pool}=require('pg');const pool=new Pool({connectionString,max:5});owned=pool;db={query:(sql,args)=>pool.query(sql,args),transaction:async fn=>{const c=await pool.connect();try{await c.query('BEGIN');const value=await fn(c);await c.query('COMMIT');return value;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}};}
  try{
    if(!(await db.query('SELECT version FROM migrations WHERE version=5')).rows.length)fail('Database chung chưa sẵn sàng. Khởi động shop và chạy migration trước.',503);
    if(requireImport&&!(await db.query("SELECT id FROM internal_imports WHERE id='legacy-json-v1'")).rows.length)fail('Chưa nhập JSON nội bộ. Chạy lệnh import một lần trước khi mở dịch vụ.',503);
  }catch(e){if(owned)await owned.end();throw e;}
  const centralAdmin=(await db.query('SELECT version FROM migrations WHERE version=6')).rows.length>0;
  const readDocument=async name=>{
    if(name==='catalog.json')return db.transaction(c=>catalog(c,true));
    if(name==='quotes.json')return(await db.query("SELECT data FROM internal_quotes ORDER BY (data->>'ts')::bigint DESC,id DESC")).rows.map(r=>r.data);
    if(name==='templates.json'&&centralAdmin){const d=await catalog(db);return {revision:d.revision,updatedAt:d.updatedAt,items:d.recipes.map(r=>staffTemplate(r,d.customerOrigin,d.products))};}
    const row=(await db.query('SELECT data FROM internal_documents WHERE name=$1',[name])).rows[0];if(!row)throw Object.assign(new Error('Missing document'),{code:'ENOENT'});return row.data;
  };
  async function writeDocument(name,value){
    if(centralAdmin)fail('Quản trị đã chuyển sang '+(process.env.SHOP_ORIGIN||'https://dathoa.smee.vn')+'/quan-tri.',410);
    return db.transaction(async c=>{
      if(name==='quotes.json')fail('Dùng thao tác báo giá riêng để giữ tính nguyên tử.');
      const old=(await c.query('SELECT data FROM internal_documents WHERE name=$1 FOR UPDATE',[name])).rows[0]?.data;
      if(old&&name!=='admin.json'&&value.revision!==old.revision+1)fail('Nội dung vừa thay đổi. Tải lại trước khi lưu.',409);
      await c.query('INSERT INTO internal_documents(name,data) VALUES($1,$2::jsonb) ON CONFLICT(name) DO UPDATE SET data=EXCLUDED.data',[name,JSON.stringify(value)]);
      await audit(c,name==='admin.json'?'account':'internal_content',name,name,name==='admin.json'?'password':old?'update':'create',name==='admin.json'?'Đổi mật khẩu admin nội bộ':'Sửa nội dung nội bộ',name==='admin.json'?{}:old||{},name==='admin.json'?{}:value);
    });
  }
  async function updateCatalog(input){
    if(centralAdmin)fail('Sửa danh mục tại trang quản trị chung dathoa.',410);
    return db.transaction(async c=>{
      await c.query('SELECT id FROM settings WHERE id=1 FOR UPDATE');const old=await catalog(c);
      if(input.revision!==old.revision)fail('Danh mục vừa được sửa ở trang khác. Tải lại bảng giá.',409);
      const checked=Pricing.validateCatalog(input),byId=new Map(old.products.map(p=>[p.id,p])),incoming=new Set(checked.products.map(p=>p.id));
      const recipes=(await c.query("SELECT data FROM recipes WHERE NOT(data ? 'deletedAt')")).rows.map(r=>r.data);
      const internalTemplates=(await c.query("SELECT data FROM internal_documents WHERE name='templates.json'")).rows[0]?.data.items||[];
      for(const p of old.products)if(!incoming.has(p.id)){
        if(old.baseRules.some(r=>r.baseId===p.id)||recipes.some(r=>r.items.some(i=>i.productId===p.id))||internalTemplates.some(r=>r.lines.some(i=>i.productId===p.id)))fail('Sản phẩm đang được chậu hoặc mẫu sử dụng. Bỏ liên kết trước khi xóa, hoặc tắt nhận đặt.');
        await c.query('DELETE FROM pot_base_rules WHERE pot_id=$1',[p.id]);
        await c.query('UPDATE products SET data=$2::jsonb WHERE id=$1',[p.id,JSON.stringify({...p,active:false,deletedAt:new Date().toISOString()})]);
        await audit(c,'product',p.id,p.name,'delete','Xóa sản phẩm từ trang nội bộ',p,{});
      }
      for(const p of checked.products){
        const previous=byId.get(p.id);
        if(previous&&old.baseRules.some(r=>r.baseId===p.id)&&p.f!=='base')fail('Đế đang có liên kết, không thể đổi nhóm.');
        if(!previous&&(await c.query('SELECT id FROM products WHERE id=$1',[p.id])).rows.length)fail('Mã sản phẩm đã dùng trong lịch sử. Hãy dùng mã mới.');
        const next={...previous,...p,unit:p.f==='lan'?'cành':['chau','base'].includes(p.f)?'cái':p.unit,active:p.f==='tt'?false:p.active,priceConfirmed:true};
        if(p.f==='decor')next.decorKind=previous?.decorKind||'foliage';
        await c.query('INSERT INTO products(id,data) VALUES($1,$2::jsonb) ON CONFLICT(id) DO UPDATE SET data=EXCLUDED.data',[p.id,JSON.stringify(next)]);
        if(p.f!=='chau')await c.query('DELETE FROM pot_base_rules WHERE pot_id=$1',[p.id]);
        await audit(c,'product',p.id,p.name,previous?'update':'create',previous?'Sửa sản phẩm từ trang nội bộ':'Thêm sản phẩm từ trang nội bộ',previous?{...previous,baseRule:old.baseRules.find(r=>r.potId===p.id)||null}:{},{...next,baseRule:p.f==='chau'?old.baseRules.find(r=>r.potId===p.id)||null:null});
      }
      const settings={...old.settings,...checked.settings,laborPerBranch:checked.settings.laborPerPlant,laborConfirmed:true,revision:old.revision+1,sharedUpdatedAt:Date.now()};delete settings.laborPerPlant;
      const oldSettings={...old.settings};delete oldSettings.laborPerPlant;
      await c.query('UPDATE settings SET data=$1::jsonb WHERE id=1',[JSON.stringify(settings)]);
      await audit(c,'settings','1','Thông số chung','update','Sửa thông số từ trang nội bộ',oldSettings,settings);
      return catalog(c);
    });
  }
  function serializeLookupVoucher(r){
    const snap=r.snapshot||{};
    const discountKind=normalizeDiscountKind(snap.discountKind);
    const expiresAt=r.expires_at?new Date(r.expires_at).toISOString():null;
    const issuedAt=r.issued_at?new Date(r.issued_at).toISOString():null;
    const usedAt=r.used_at?new Date(r.used_at).toISOString():null;
    const effectiveStatus=effectiveVoucherStatus({status:r.status,expiresAt});
    return {
      code:r.code,
      voucherTypeId:r.voucher_type_id,
      voucherTypeName:snap.name||r.voucher_type_id,
      programName:snap.programName||'',
      discountKind,
      discountKindLabel:voucherDiscountKinds[discountKind],
      discountMin:snap.discountMin==null?0:Number(snap.discountMin),
      discountMax:snap.discountMax==null?0:Number(snap.discountMax),
      percentMin:snap.percentMin==null?0:Number(snap.percentMin),
      percentMax:snap.percentMax==null?0:Number(snap.percentMax),
      maxDiscountAmount:snap.maxDiscountAmount==null?null:Number(snap.maxDiscountAmount),
      comboBenefit:snap.comboBenefit||'',
      extraNote:snap.extraNote||'',
      description:snap.description||'',
      benefitSummary:formatBenefitSummary(snap,r.benefit_override),
      orderRangeText:formatOrderRange(snap.minOrderAmount,snap.maxOrderAmount),
      minOrderAmount:snap.minOrderAmount==null?0:Number(snap.minOrderAmount),
      maxOrderAmount:snap.maxOrderAmount==null?null:Number(snap.maxOrderAmount),
      customerName:r.customer_name,
      customerPhone:r.customer_phone,
      customerOrg:r.customer_org||'',
      effectiveStatus,
      issuedAt,
      expiresAt,
      usedAt,
      usedOrderCode:r.used_order_code||''
    };
  }
  async function createQuote(input){
    return db.transaction(async c=>{
      const current=await catalog(c,true);
      if(input.revision!==current.revision)fail('Bảng giá đã thay đổi. Cập nhật bảng giá trước khi lưu.',409);
      const result=Pricing.quoteFromCatalog(input,current);if(result.sell<=0&&!result.hasQuoteOnly)fail('Chưa có thành phần có giá để lưu.');
      let appliedVoucher=null;
      const voucherCode=typeof input.voucherCode==='string'?input.voucherCode.trim().toUpperCase():'';
      if(voucherCode){
        const hasTable=(await c.query("SELECT to_regclass('public.vouchers_issued') IS NOT NULL AS ok")).rows[0]?.ok;
        if(!hasTable)fail('Hệ thống voucher chưa sẵn sàng.',400);
        const vRow=(await c.query('SELECT code,voucher_type_id,status,customer_name,customer_phone,customer_org,benefit_override,snapshot,used_order_code,issued_at,expires_at,used_at FROM vouchers_issued WHERE upper(code)=$1',[voucherCode])).rows[0];
        if(!vRow)fail('Không tìm thấy mã voucher “'+voucherCode+'” đã cấp cho khách hàng.',404);
        const v=serializeLookupVoucher(vRow);
        const vCalc=calculateVoucherDiscount(v,{min:result.sellMin??result.sell,max:result.sellMax??result.sell},{chosenDiscount:input.voucherAppliedDiscount,chosenPercent:input.voucherAppliedPercent});
        if(!vCalc.eligible)fail(vCalc.reason||'Voucher chưa đủ điều kiện áp dụng cho báo giá này.',400);
        appliedVoucher={
          code:v.code,
          voucherTypeId:v.voucherTypeId,
          voucherTypeName:v.voucherTypeName,
          programName:v.programName,
          discountKind:v.discountKind,
          discountKindLabel:v.discountKindLabel,
          customerName:v.customerName,
          customerPhone:v.customerPhone,
          customerOrg:v.customerOrg,
          benefitSummary:v.benefitSummary,
          orderRangeText:v.orderRangeText,
          description:v.description,
          comboBenefit:v.comboBenefit,
          discountMin:vCalc.discountMin,
          discountMax:vCalc.discountMax,
          sellBeforeMin:vCalc.orderMin,
          sellBeforeMax:vCalc.orderMax,
          finalSellMin:vCalc.finalMin,
          finalSellMax:vCalc.finalMax,
          isGiftOnly:vCalc.isGiftOnly
        };
      }
      const ts=Date.now(),id=randomBytes(10).toString('hex'),quote={...result,...(appliedVoucher?{voucher:appliedVoucher}:{}),id,code:'BG-'+new Date(ts).toISOString().slice(0,10).replace(/-/g,'')+'-'+id.slice(0,6).toUpperCase(),ts,catalogRevision:current.revision};
      await c.query('INSERT INTO internal_quotes(id,data) VALUES($1,$2::jsonb)',[id,JSON.stringify(quote)]);
      await audit(c,'internal_quote',id,quote.code,'create','Lưu báo giá nội bộ',{},quote);return quote;
    });
  }
  async function deleteQuote(id){if(centralAdmin)fail('Xóa báo giá tại admin chung dathoa.',410);return db.transaction(async c=>{const old=(await c.query('DELETE FROM internal_quotes WHERE id=$1 RETURNING data',[id])).rows[0]?.data;if(old)await audit(c,'internal_quote',id,old.code,'delete','Xóa báo giá nội bộ',old,{});});}
  async function lookupVouchers(query={}){
    const hasTable=(await db.query("SELECT to_regclass('public.vouchers_issued') IS NOT NULL AS ok")).rows[0]?.ok;
    if(!hasTable)return {items:[],total:0,queryRequired:true,minQueryLength:3,counts:{all:0,unused:0,used:0,expired:0}};
    const rows=(await db.query('SELECT code,voucher_type_id,status,customer_name,customer_phone,customer_org,benefit_override,snapshot,used_order_code,issued_at,expires_at,used_at FROM vouchers_issued ORDER BY issued_at DESC')).rows;
    const all=rows.map(serializeLookupVoucher);
    const q=String(query.q||''),status=String(query.status||'all');
    const counts={
      all:all.length,
      unused:all.filter(v=>v.effectiveStatus==='unused').length,
      used:all.filter(v=>v.effectiveStatus==='used').length,
      expired:all.filter(v=>v.effectiveStatus==='expired').length
    };
    if(!hasValidLookupQuery(q)){
      return {items:[],total:0,queryRequired:true,minQueryLength:3,counts};
    }
    const matched=all.filter(v=>matchesVoucherLookup(v,q,status));
    const items=matched.slice(0,25);
    return {items,total:matched.length,truncated:matched.length>items.length,queryRequired:false,minQueryLength:3,counts};
  }
  return {centralAdmin,read:readDocument,write:writeDocument,updateCatalog,createQuote,deleteQuote,lookupVouchers,close:()=>owned?owned.end():Promise.resolve(),db};
}

async function importLegacy({db,dataDir}){
  const read=async(name,fallback)=>{try{return JSON.parse(await fs.readFile(path.join(dataDir,name),'utf8'));}catch(e){if(e.code==='ENOENT'&&fallback)return JSON.parse(await fs.readFile(path.join(__dirname,fallback),'utf8'));throw e;}};
  const [legacy,quotes,admin,guides,templates]=await Promise.all([read('catalog.json'),read('quotes.json'),read('admin.json'),read('guides.json','guides.seed.json'),read('templates.json','templates.seed.json')]);
  const valid=Pricing.validateCatalog(legacy);
  if(!Array.isArray(quotes)||quotes.some(q=>typeof q.id!=='string'||!Number.isFinite(q.ts))||!admin.salt||!admin.hash)fail('Dữ liệu JSON nội bộ không hợp lệ; chưa nhập.');
  return db.transaction(async c=>{
    await c.query('SELECT id FROM settings WHERE id=1 FOR UPDATE');
    if((await c.query("SELECT id FROM internal_imports WHERE id='legacy-json-v1'")).rows.length)return {alreadyImported:true};
    const count=(await c.query('SELECT (SELECT count(*) FROM orders)::text AS orders,(SELECT count(*) FROM admin_audit)::text AS audit')).rows[0];
    if(Number(count.orders)||Number(count.audit))fail('Database đích đã có đơn hoặc chỉnh sửa. Không tự ghi đè danh mục; cần đối chiếu dữ liệu trước.');
    const before=(await c.query('SELECT data FROM products ORDER BY id')).rows.map(r=>r.data),oldSettings=(await c.query('SELECT data FROM settings WHERE id=1')).rows[0].data;
    const seed=require('./catalog.seed.json').products;
    if(before.length!==seed.length||before.some(p=>!seed.some(s=>s.id===p.id&&s.name===p.name&&s.price===p.price)))fail('Danh mục đích đã khác seed; không tự ghi đè.');
    await c.query('INSERT INTO internal_imports(id,snapshot) VALUES($1,$2::jsonb)',['legacy-json-v1',JSON.stringify({legacy:{catalog:legacy,quotes,admin,guides,templates},previousShared:{products:before,settings:oldSettings}})]);
    const ids=new Set(valid.products.map(p=>p.id));
    for(const p of before)if(!ids.has(p.id))await c.query('UPDATE products SET data=$2::jsonb WHERE id=$1',[p.id,JSON.stringify({...p,active:false,deletedAt:new Date().toISOString()})]);
    for(const p of valid.products){const next={...p,unit:p.f==='lan'?'cành':p.unit,active:p.f==='tt'?false:p.active,priceConfirmed:true,...(p.f==='lan'?{legacyPricing:{unit:p.unit,price:p.price,name:p.name}}:{}),...(p.f==='decor'?{decorKind:'foliage'}:{})};await c.query('INSERT INTO products(id,data) VALUES($1,$2::jsonb) ON CONFLICT(id) DO UPDATE SET data=EXCLUDED.data',[p.id,JSON.stringify(next)]);}
    const settings={...oldSettings,...valid.settings,laborPerBranch:valid.settings.laborPerPlant,laborConfirmed:true,revision:Math.max(Number(legacy.revision||1),oldSettings.revision)+1,sharedUpdatedAt:Date.now()};delete settings.laborPerPlant;
    await c.query('UPDATE settings SET data=$1::jsonb WHERE id=1',[JSON.stringify(settings)]);
    for(const q of quotes)await c.query('INSERT INTO internal_quotes(id,data) VALUES($1,$2::jsonb)',[q.id,JSON.stringify(q)]);
    const products=new Map(valid.products.map(p=>[p.id,p]));
    const normalizedTemplates={...templates,items:templates.items.map(t=>({...t,legacyLines:copy(t.lines),lines:t.lines.filter(l=>products.get(l.productId)?.f!=='tt')}))};
    for(const [name,data]of [['admin.json',admin],['guides.json',guides],['templates.json',normalizedTemplates]])await c.query('INSERT INTO internal_documents(name,data) VALUES($1,$2::jsonb)',[name,JSON.stringify(data)]);
    await audit(c,'settings','1','Nhập dữ liệu nội bộ','create','Nhập JSON nội bộ một lần; giữ số tiền, báo giá và mật khẩu',{}, {products:valid.products.length,quotes:quotes.length});
    await unifyAdminData(c);
    return {imported:true,products:valid.products.length,quotes:quotes.length};
  });
}
module.exports={open,importLegacy};
