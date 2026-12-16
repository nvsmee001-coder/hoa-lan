(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./hoa-lan-shop/lib/shared/recipe-adjustment.cjs'),require('./hoa-lan-shop/lib/shared/images.cjs'),require('./hoa-lan-shop/lib/shared/product-selling.cjs'));
  else root.LanPricing = factory(root.LanRecipePricing,root.LanImages,root.LanProductSelling);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (recipeEngine,images,selling) {
  'use strict';
  const groups = ['lan', 'chau', 'tt', 'go', 'decor', 'base'];
  const fail = message => { throw new Error(message); };
  function number(value, label, max = 1e10, integer = false) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max || (integer && !Number.isInteger(value))) fail(label + ' không hợp lệ.');
    return value;
  }
  function text(value, max = 500) { return String(value ?? '').trim().slice(0, max); }
  const imageUrl=images.imageUrl;
  function validateCatalog(input) {
    if (!input || !Array.isArray(input.products) || input.products.length > 2000 || !input.settings) fail('Dữ liệu danh mục không hợp lệ.');
    const ids = new Set();
    const products = input.products.map(p => {
      if (!p || !groups.includes(p.f) || typeof p.id !== 'string' || !/^[\w-]{1,80}$/.test(p.id) || ids.has(p.id)) fail('Mã sản phẩm bị trùng hoặc không hợp lệ.');
      ids.add(p.id);
      const name = text(p.name, 150), unit = text(p.unit, 30);
      if (!name || !unit) fail('Cần nhập tên và đơn vị sản phẩm.');
      return {id:p.id, f:p.f, name, unit, price:p.price==null&&(selling.fixed(p)||selling.ranged(p)||selling.quoteOnly(p))?null:number(p.price, 'Đơn giá', 1e9, true),pricingMode:p.pricingMode||'cost',salePrice:selling.fixed(p)?number(p.salePrice,'Giá bán cố định',1e9,true):p.salePrice,salePriceMin:selling.ranged(p)?number(p.salePriceMin,'Giá bán từ',1e9,true):p.salePriceMin,salePriceMax:selling.ranged(p)?number(p.salePriceMax,'Giá bán đến',1e9,true):p.salePriceMax,includesLabor:p.f==='lan'&&p.includesLabor===true,potTier:p.potTier||'',quantityStep:p.quantityStep,branchesPerUnit:p.branchesPerUnit,packageLabor:p.packageLabor,selectionGuide:text(p.selectionGuide,2000), img:imageUrl(p.img), description:text(p.description, 2000), color:text(p.color, 80), size:text(p.size, 150), active:p.active !== false};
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
    const entries=groups.flatMap(f=>(q.lines[f]||[]).map(l=>{const source=catalog?.products?.find(p=>p.id===l.lid),product={...source,...l,id:l.lid,f,unit:l.unit||source?.unit};if(f==='lan'&&!catalog?.sharedDatabase&&!product.packageLabor&&product.branchesPerUnit==null)product.branchesPerUnit=1;return {product,quantity:l.qty,included:!!l.includedInPot};}));
    const settings={...catalog?.settings,markup:q.markup,round:q.round,laborPerBranch:q.cong.mode==='canh'?q.cong.price:catalog?.settings?.laborPerPlant||0,laborPackage:q.cong.mode==='goi'?q.cong.price:catalog?.settings?.laborPackage||0};
    const priced=selling.priceEntries(entries,settings,q.cong.mode),sub=Object.fromEntries(groups.map(f=>[f,entries.filter(e=>e.product.f===f).reduce((sum,e)=>sum+(e.product.price??0)*e.quantity,0)]));sub.cong=priced.laborCost;
    const {cost,raw,total:sell,totalMin:sellMin,totalMax:sellMax,isRange,hasQuoteOnly}=priced,lanQty=priced.branchCount,congQty=priced.laborQuantity;
    const result={...priced,sub,lanQty,congQty,cost,raw,sell,sellMin,sellMax,isRange,hasQuoteOnly,profit:priced.costKnown?sell-cost:null,profitMax:priced.costKnown?sellMax-cost:null};
    if(catalog?.centralAdmin&&q.recipeId){
      const recipe=(catalog.recipes||[]).find(r=>r.id===q.recipeId&&(r.staffPublished??r.published));
      if(!recipe)fail('Mẫu đã ẩn hoặc thay đổi. Bỏ áp giá mẫu để tính riêng theo thành phần.');
      if(q.lines.chau.length!==1)fail('Hãy chọn đúng một chậu cho mẫu.');
      const normal={lines:Object.fromEntries(groups.map(f=>[f,[]])),cong:{mode:recipe.laborMode}};
      for(const item of recipe.items){const p=catalog.products.find(p=>p.id===item.productId);if(!p)fail('Thành phần mẫu đã thay đổi.');normal.lines[p.f].push({lid:p.id,qty:item.quantity});}
      const baseline=quoteFromCatalog(normal,catalog);
      const choices=value=>groups.flatMap(f=>(value.lines[f]||[]).map(l=>({productId:l.lid,quantity:l.qty})));
      const bundled=recipeEngine.applyRecipePrice({...priced,total:sell,totalMin:sellMin,totalMax:sellMax,cost,branchCount:lanQty,choices:choices(q),calculation:{...result,laborMode:q.cong.mode}},
        {hasMainFlowers:baseline.hasMainFlowers,branchCountKnown:baseline.branchCountKnown,total:baseline.sell,totalMin:baseline.sellMin,totalMax:baseline.sellMax,cost:baseline.cost,branchCount:baseline.lanQty,choices:choices(baseline),calculation:{...baseline}},recipe,catalog.products);
      return {...result,sell:bundled.total,sellMin:bundled.totalMin,sellMax:bundled.totalMax,isRange:bundled.isRange,hasQuoteOnly:bundled.hasQuoteOnly,profit:result.costKnown?bundled.total-cost:null,profitMax:result.costKnown?bundled.totalMax-cost:null,recipePricing:bundled.recipePricing,calculation:bundled.calculation};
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
        const qty = number(l.qty, 'Số lượng ' + p.name, 10000);
        if(!selling.validQuantity(p,qty))fail('Số lượng '+p.name+' cần theo đúng bước và đơn vị bán.');
        if (!qty) fail('Số lượng phải lớn hơn 0.');
        count++;
        return {lid:p.id, name:p.name, unit:p.unit, price:p.price, img:p.img, pricingMode:p.pricingMode,salePrice:p.salePrice,salePriceMin:p.salePriceMin,salePriceMax:p.salePriceMax,includesLabor:p.includesLabor,potTier:p.potTier,quantityStep:p.quantityStep,branchesPerUnit:p.branchesPerUnit,packageLabor:p.packageLabor, qty};
      });
    }
    if(catalog.sharedDatabase){
      if(q.lines.chau.length>1||q.lines.chau.some(l=>l.qty!==1))fail('Mỗi cấu hình chỉ chọn một chậu, số lượng 1.');
      const rule=(catalog.baseRules||[]).find(r=>r.potId===q.lines.chau[0]?.lid);
      if(q.lines.base.some(l=>!rule||l.lid!==rule.baseId||l.qty!==1))fail('Đế phải đi cùng đúng chậu đã chọn.');
      if(rule){
        const base=products.get(rule.baseId);if(!base||base.f!=='base')fail('Đế bắt buộc đang ngừng nhận đặt.');
        q.lines.base=[{lid:base.id,name:base.name,unit:base.unit,img:base.img,pricingMode:base.pricingMode,salePrice:base.salePrice,salePriceMin:base.salePriceMin,salePriceMax:base.salePriceMax,quantityStep:base.quantityStep,qty:1,price:rule.pricing==='included'?0:base.price,automatic:true,includedInPot:rule.pricing==='included'}];
      }
    }
    if (!count) fail('Hãy chọn ít nhất một sản phẩm.');
    if (!['canh','goi'].includes(input.cong?.mode)) fail('Cách tính công không hợp lệ.');
    const recipe=catalog.centralAdmin&&input.recipeId&&(catalog.recipes||[]).find(r=>r.id===input.recipeId&&(r.staffPublished??r.published));
    if(catalog.centralAdmin&&input.recipeId&&!recipe)fail('Mẫu đã ẩn hoặc thay đổi. Bỏ áp giá mẫu để tính riêng.');
    if(recipe)q.recipeId=recipe.id;
    q.cong.mode = q.lines.lan.some(l=>l.packageLabor)?'goi':recipe?recipe.laborMode:input.cong.mode;
    q.cong.price = q.cong.mode === 'goi' ? catalog.settings.laborPackage : catalog.settings.laborPerPlant;
    q.customer = text(input.customer, 150); q.name = text(input.name, 150); q.note = text(input.note, 2000);
    return {...q, ...calculate(q,catalog)};
  }
  return {groups, selling, imageUrl, validateCatalog, blank, calculate, quoteFromCatalog};
});
