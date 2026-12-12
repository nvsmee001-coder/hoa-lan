(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./hoa-lan-shop/lib/shared/recipe-adjustment.cjs'));
  else root.LanPricing = factory(root.LanRecipePricing);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (recipeEngine) {
  'use strict';
  const groups = ['lan', 'chau', 'tt', 'go', 'decor', 'base'];
  const fail = message => { throw new Error(message); };
  function number(value, label, max = 1e10, integer = false) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max || (integer && !Number.isInteger(value))) fail(label + ' không hợp lệ.');
    return value;
  }
  function text(value, max = 500) { return String(value ?? '').trim().slice(0, max); }
  function imageUrl(value) {
    value = text(value, 2000);
    if (!value) return '';
    if (/^\/images\/[\w.-]+$/.test(value)) return value;
    let url;
    try { url = new URL(value); } catch { fail('Link ảnh phải bắt đầu bằng https:// hoặc http://.'); }
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) fail('Link ảnh không hợp lệ.');
    // Link chia sẻ Drive vẫn cần quyền xem công khai của chủ ảnh.
    const drive = url.hostname === 'drive.google.com' || url.hostname === 'www.drive.google.com';
    const id = drive && (url.pathname.match(/\/file\/d\/([\w-]+)/)?.[1] || url.searchParams.get('id'));
    if (id && /^[\w-]+$/.test(id)) return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w1000';
    return url.href;
  }
  function validateCatalog(input) {
    if (!input || !Array.isArray(input.products) || input.products.length > 2000 || !input.settings) fail('Dữ liệu danh mục không hợp lệ.');
    const ids = new Set();
    const products = input.products.map(p => {
      if (!p || !groups.includes(p.f) || typeof p.id !== 'string' || !/^[\w-]{1,80}$/.test(p.id) || ids.has(p.id)) fail('Mã sản phẩm bị trùng hoặc không hợp lệ.');
      ids.add(p.id);
      const name = text(p.name, 150), unit = text(p.unit, 30);
      if (!name || !unit) fail('Cần nhập tên và đơn vị sản phẩm.');
      return {id:p.id, f:p.f, name, unit, price:number(p.price, 'Đơn giá', 1e9, true), img:imageUrl(p.img), description:text(p.description, 2000), color:text(p.color, 80), size:text(p.size, 150), active:p.active !== false};
    });
    const s = input.settings;
    const settings = {shopName:text(s.shopName, 100) || 'Tính giá chậu lan', markup:number(s.markup, 'Tỷ lệ cộng trên vốn', 1000), round:number(s.round, 'Bước làm tròn', 1e7, true), laborPerPlant:number(s.laborPerPlant, 'Công mỗi cây', 1e9, true), laborPackage:number(s.laborPackage, 'Công trọn gói', 1e9, true)};
    return {products, settings};
  }
  function blank(settings) {
    const mode=settings.defaultLaborMode==='goi'?'goi':'canh';
    return {lines:Object.fromEntries(groups.map(f=>[f,[]])),cong:{mode,auto:true,qty:0,price:mode==='goi'?settings.laborPackage:settings.laborPerPlant},markup:settings.markup,round:settings.round,customer:'',name:'',note:''};
  }
  function calculate(q,catalog) {
    const sub = {};
    for (const f of groups) sub[f] = (q.lines[f]||[]).reduce((sum, l) => sum + l.qty * l.price, 0);
    const lanQty = q.lines.lan.reduce((sum,l) => sum + l.qty, 0);
    const congQty = q.cong.mode === 'goi' ? 1 : lanQty;
    sub.cong = congQty * q.cong.price;
    const cost = Object.values(sub).reduce((sum,n) => sum + n, 0);
    const raw = Math.round(cost * (1 + q.markup / 100));
    const sell = q.round > 0 ? Math.ceil(raw / q.round) * q.round : raw;
    const result={sub, lanQty, congQty, cost, raw, sell, profit:sell-cost};
    if(catalog?.centralAdmin&&q.recipeId){
      const recipe=(catalog.recipes||[]).find(r=>r.id===q.recipeId&&(r.staffPublished??r.published));
      if(!recipe)fail('Mẫu đã ẩn hoặc thay đổi. Bỏ áp giá mẫu để tính riêng theo thành phần.');
      if(q.lines.chau.length!==1)fail('Hãy chọn đúng một chậu cho mẫu.');
      const normal={lines:Object.fromEntries(groups.map(f=>[f,[]])),cong:{mode:recipe.laborMode}};
      for(const item of recipe.items){const p=catalog.products.find(p=>p.id===item.productId);if(!p)fail('Thành phần mẫu đã thay đổi.');normal.lines[p.f].push({lid:p.id,qty:item.quantity});}
      const baseline=quoteFromCatalog(normal,catalog);
      const choices=value=>groups.flatMap(f=>(value.lines[f]||[]).map(l=>({productId:l.lid,quantity:l.qty})));
      const priced=recipeEngine.applyRecipePrice({total:sell,cost,branchCount:lanQty,choices:choices(q),calculation:{...result,laborMode:q.cong.mode}},
        {total:baseline.sell,cost:baseline.cost,branchCount:baseline.lanQty,choices:choices(baseline),calculation:{...baseline}},recipe,catalog.products);
      return {...result,sell:priced.total,profit:priced.total-cost,recipePricing:priced.recipePricing,calculation:priced.calculation};
    }
    return result;
  }
  function quoteFromCatalog(input, catalog) {
    if (!input || !input.lines) fail('Báo giá không hợp lệ.');
    const q = blank(catalog.settings);
    const products = new Map(catalog.products.filter(p=>p.active).map(p=>[p.id,p]));
    let count = 0;
    for (const f of groups) {
      const inputLines=input.lines[f]??[];
      if (!Array.isArray(inputLines) || inputLines.length > (catalog.centralAdmin?800:200)) fail('Danh sách sản phẩm không hợp lệ.');
      const seen = new Set();
      q.lines[f] = inputLines.filter(l=>!(catalog.sharedDatabase&&f==='base'&&l.automatic)).map(l => {
        const p = products.get(l?.lid);
        if (!p || p.f !== f || seen.has(p.id)) fail('Sản phẩm đã ngừng bán hoặc không có trong bảng giá. Hãy cập nhật bảng giá.');
        seen.add(p.id);
        const qty = number(l.qty, 'Số lượng ' + p.name, 10000, ['lan','chau','base'].includes(f));
        if (!qty) fail('Số lượng phải lớn hơn 0.');
        count++;
        return {lid:p.id, name:p.name, unit:p.unit, price:p.price, img:p.img, qty};
      });
    }
    if(catalog.sharedDatabase){
      if(q.lines.chau.length>1||q.lines.chau.some(l=>l.qty!==1))fail('Mỗi cấu hình chỉ chọn một chậu, số lượng 1.');
      const rule=(catalog.baseRules||[]).find(r=>r.potId===q.lines.chau[0]?.lid);
      if(q.lines.base.some(l=>!rule||l.lid!==rule.baseId||l.qty!==1))fail('Đế phải đi cùng đúng chậu đã chọn.');
      if(rule){
        const base=products.get(rule.baseId);if(!base||base.f!=='base')fail('Đế bắt buộc đang ngừng nhận đặt.');
        q.lines.base=[{lid:base.id,name:base.name,unit:base.unit,img:base.img,qty:1,price:rule.pricing==='included'?0:base.price,automatic:true,includedInPot:rule.pricing==='included'}];
      }
    }
    if (!count) fail('Hãy chọn ít nhất một sản phẩm.');
    if (!['canh','goi'].includes(input.cong?.mode)) fail('Cách tính công không hợp lệ.');
    const recipe=catalog.centralAdmin&&input.recipeId&&(catalog.recipes||[]).find(r=>r.id===input.recipeId&&(r.staffPublished??r.published));
    if(catalog.centralAdmin&&input.recipeId&&!recipe)fail('Mẫu đã ẩn hoặc thay đổi. Bỏ áp giá mẫu để tính riêng.');
    if(recipe)q.recipeId=recipe.id;
    q.cong.mode = recipe?recipe.laborMode:input.cong.mode;
    q.cong.price = q.cong.mode === 'goi' ? catalog.settings.laborPackage : catalog.settings.laborPerPlant;
    q.customer = text(input.customer, 150); q.name = text(input.name, 150); q.note = text(input.note, 2000);
    return {...q, ...calculate(q,catalog)};
  }
  return {groups, imageUrl, validateCatalog, blank, calculate, quoteFromCatalog};
});
