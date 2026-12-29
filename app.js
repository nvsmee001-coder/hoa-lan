'use strict';
{
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const P=LanPricing, F=[{k:'lan',n:'Hoa lan',u:'cành'},{k:'cong',n:'Công cắm',u:'cành'},{k:'chau',n:'Chậu',u:'cái'},{k:'tt',n:'Vật tư lưu trữ',u:'cái'},{k:'go',n:'Gỗ lũa',u:'cái'},{k:'decor',n:'Cây lá phụ / decor',u:'cây'},{k:'base',n:'Đế chậu',u:'cái'}];
const FN=Object.fromEntries(F.map(f=>[f.k,f]));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtM=n=>Math.round(n||0).toLocaleString('vi-VN'), fmtQ=n=>(n||0).toLocaleString('vi-VN',{maximumFractionDigits:6});
const fmtRange=(a,b)=>a==null&&b==null?'Liên hệ báo giá':a===b||b==null?fmtM(a)+' đ':fmtM(a)+' – '+fmtM(b)+' đ';
const PT=window.LanPricingTables;
const V=window.LanVouchers;
const quickState={wMode:'preorder',wRegular:20,wYellow:0,pBranches:7,pTier:'medium',pWood:false,pDecor:false};
const voucherState={q:'',status:'all',loading:false,loaded:false,queryRequired:true,truncated:false,total:0,error:'',items:[],counts:{all:0,unused:0,used:0,expired:0},timer:null};
const calcVoucher={selected:null,chosenDiscount:'',chosenPercent:'',query:'',loading:false,error:'',results:[],searched:false};
const fmtD=t=>new Date(t).toLocaleString('vi-VN');
const clone=o=>JSON.parse(JSON.stringify(o));
const SV='<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
const ICON={lan:SV+'<path d="M16 15c-3-6-9-6-10-2s4 6 10 2zM16 15c3-6 9-6 10-2s-4 6-10 2zM16 15c-5 1-7 6-4 8s4-3 4-8zM16 15c5 1 7 6 4 8s-4-3-4-8z"/><circle cx="16" cy="15" r="2"/></svg>',cong:SV+'<circle cx="9" cy="23" r="3.5"/><circle cx="23" cy="23" r="3.5"/><path d="M11.5 20.5 22 6M20.5 20.5 10 6"/></svg>',chau:SV+'<path d="M7 13h18l-3 13H10zM5 9h22v4H5z"/></svg>',tt:SV+'<path d="M16 16 6 10v12zM16 16l10-6v12zM16 16l-4 10M16 16l4 10"/></svg>',go:SV+'<path d="M4 22c6-1 9-4 13-4s7 2 11-1M10 20c1-4 0-7-3-10M18 18c2-3 5-5 9-5"/></svg>'};
ICON.decor=ICON.lan;ICON.base=ICON.chau;
for(const f of F.filter(f=>['decor','base'].includes(f.k))){
  $('#sec-go').insertAdjacentHTML('afterend',`<section class="fac" id="sec-${f.k}"><header><span class="ico" data-ico="${f.k}"></span><h2>${f.n}<small>${f.k==='base'?'Đế bắt buộc tự đi theo đúng chậu':'Cây lá phụ, cỏ, hoa phụ và trúc'}</small></h2><b class="sub" id="sub-${f.k}">0</b></header><div id="lines-${f.k}"></div>${f.k==='decor'?'<div class="facts"><button class="btn pri" data-pick="decor">Chọn từ thư viện</button></div>':''}</section>`);
  $('[data-go="go"]').parentElement.insertAdjacentHTML('beforeend',`<button data-go="${f.k}"><b>${f.n}</b><span id="nv-${f.k}">0</span></button>`);
  $('#productGroup').insertAdjacentHTML('beforeend',`<option value="${f.k}">${f.n}</option>`);
}
$$('[data-ico]').forEach(el=>el.innerHTML=ICON[el.dataset.ico]);
let catalog=null, q=null, hist=[], authenticated=false, view='calc', editingId=null, adminDirty=false;
let loading=false, saving=false, toastTimer, modalGroup='lan', modalFocus=null;
let resources=null,resourcesPromise=null,resourceStylesPromise=null;
const updateDirty=()=>{adminDirty=$$('#adminBody form[data-dirty]').length>0;};
const hasUnsavedChanges=()=>adminDirty||resources?.isDirty();
const validProducts=()=>catalog.products.filter(p=>p.active);
const normalize=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
function toast(message){$('#tmsg').textContent=message;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,5000);}
function message(id,text,bad=false){const el=$(id);el.textContent=text;el.classList.toggle('error',bad);}
async function api(route,options={}) {
  const response=await fetch(route,{...options,headers:{'Content-Type':'application/json',...options.headers}});
  let data;try{data=await response.json();}catch{throw new Error('Máy chủ chưa sẵn sàng. Hãy chạy bằng node server.js, không mở trực tiếp file HTML.');}
  if(!response.ok){const e=new Error(data.error||'Yêu cầu chưa thành công.');e.status=response.status;throw e;}return data;
}
function money(value,label='Số tiền'){
  let s=String(value).trim();if(/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
  if(!/^\d+$/.test(s)||!Number.isSafeInteger(Number(s))||Number(s)>1e9)throw new Error(label+' cần là số nguyên từ 0 đến 1.000.000.000.');return Number(s);
}
function decimal(value,label,max=10000,integer=false){
  const s=String(value).trim();const n=Number(s.replace(',','.'));
  if(!/^\d+(?:[.,]\d{1,6})?$/.test(s)||n>max||(integer&&!Number.isInteger(n)))throw new Error(label+(integer?' cần là số nguyên':' không hợp lệ')+'.');return n;
}
function thumb(p){let url='';try{url=P.imageUrl(p.img);if(url.startsWith('/')&&catalog?.sharedDatabase)url=catalog.customerOrigin+url;}catch{}return url?`<img src="${esc(url)}" alt="${esc(p.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:'<span class="image-fallback">Chưa có ảnh</span>';}
// Link sai/quyền Drive chưa công khai không làm vỡ thẻ sản phẩm.
document.addEventListener('error',e=>{if(e.target.tagName==='IMG'){const el=e.target;el.replaceWith(Object.assign(document.createElement('span'),{className:'image-fallback',textContent:'Không tải được ảnh'}));}},true);
function draftStore(){try{localStorage.setItem('lanq.v2.draft',JSON.stringify(q));}catch{ /* Bản nháp tạm; báo giá chỉ báo lưu thành công sau khi VPS xác nhận. */ }}
function alignDraft(source){
  const fresh=P.blank(catalog.settings), removed=[];
  if(!source||!source.lines)return {fresh,removed};
  const products=new Map(validProducts().map(p=>[p.id,p]));
  for(const f of P.groups){
    if(!Array.isArray(source.lines[f]))continue;
    const seen=new Set();
    for(const l of source.lines[f]){
      if(catalog.sharedDatabase&&f==='base'&&l.automatic)continue;
      const p=products.get(l.lid);
      if(!p||p.f!==f){removed.push(l.name||'Sản phẩm');continue;}
      if(seen.has(p.id)||!Number.isFinite(l.qty)||l.qty<=0||l.qty>10000||!P.selling.validQuantity(p,l.qty))continue;
      seen.add(p.id);fresh.lines[f].push({lid:p.id,name:p.name,unit:p.unit,price:p.price,img:p.img,qty:l.qty});
    }
  }
  fresh.cong.mode=source.cong?.mode==='goi'?'goi':'canh';fresh.cong.price=fresh.cong.mode==='goi'?catalog.settings.laborPackage:catalog.settings.laborPerPlant;
  if(catalog.centralAdmin&&source.recipeId)fresh.recipeId=source.recipeId;
  for(const key of ['customer','name','note'])fresh[key]=typeof source[key]==='string'?source[key]:'';
  return {fresh,removed};
}
function totals(){
  if(catalog?.sharedDatabase){
    q.lines.base=q.lines.base.filter(l=>!l.automatic);
    if(P.groups.some(f=>q.lines[f].length))try{q=P.quoteFromCatalog(q,catalog);}catch(e){return {...P.calculate({...q,recipeId:undefined},catalog),pricingError:e.message};}
  }
  try{return P.calculate(q,catalog);}catch(e){return {...P.calculate({...q,recipeId:undefined},catalog),pricingError:e.message};}
}
function lineProduct(l){return catalog?.products.find(p=>p.id===l.lid)||l;}
function linePriceRange(l){const p=lineProduct(l);if(l.includedInPot)return {min:0,max:0,quoteOnly:false};if(P.selling.quoteOnly(p))return {min:null,max:null,quoteOnly:true};if(P.selling.ranged(p))return {min:p.salePriceMin,max:p.salePriceMax,quoteOnly:false};if(P.selling.fixed(p))return {min:p.salePrice,max:p.salePrice,quoteOnly:false};return {min:l.price,max:l.price,quoteOnly:false};}
function linePrice(l){return linePriceRange(l).min??0;}
function formatLineUnit(l){const p=lineProduct(l),r=linePriceRange(l);if(r.quoteOnly)return 'Liên hệ báo giá';if(P.selling.ranged(p))return fmtRange(r.min,r.max)+' / '+esc(l.unit)+' · Khung giá';if(P.selling.fixed(p))return fmtM(r.min)+' đ / '+esc(l.unit)+' · Giá bán cố định';return fmtM(r.min)+' đ / '+esc(l.unit);}
function formatLineTotal(l){const r=linePriceRange(l);if(r.quoteOnly)return 'Báo giá riêng';return fmtRange(l.qty*r.min,l.qty*r.max);}
function renderLines(f){
  $('#lines-'+f).innerHTML=(q.lines[f]||[]).map((l,i)=>{const p=lineProduct(l);const presets=f==='lan'&&P.selling.inputStep(p)===1&&PT?`<div class="line-presets" aria-label="Chọn nhanh số cành">${PT.branchPresets.map(n=>`<button type="button" data-branch-preset="${n}" class="${l.qty===n?'on':''}">${n}</button>`).join('')}</div>`:'';return `<div class="ln" data-f="${f}" data-i="${i}">
    <span class="th"><span class="ph">${thumb({...l,f})}</span></span>
    <div class="nm"><strong>${esc(l.name)}</strong><div class="sm">${formatLineUnit(l)}${p.includesLabor?' · Đã gồm công cắm':''}</div></div>
    <label class="fq"><span>Số lượng (${esc(l.unit)})</span><span class="qs"><button type="button" class="sb" data-st="-1" aria-label="Bớt ${esc(l.name)}">−</button><input class="f-in num" data-qty inputmode="${['lan','chau'].includes(f)?'numeric':'decimal'}" aria-label="Số lượng ${esc(l.name)}" value="${fmtQ(l.qty)}"><button type="button" class="sb" data-st="1" aria-label="Thêm ${esc(l.name)}">+</button></span></label>
    <div class="fp sm">Theo bảng giá chung</div><output class="tt">${formatLineTotal(l)}</output><button class="x" data-remove aria-label="Xóa ${esc(l.name)}">×</button>${presets}</div>`;}).join('')||'<p class="empty">Chưa chọn sản phẩm.</p>';
  if(catalog?.sharedDatabase&&f==='base')$$('#lines-base .ln').forEach(el=>{el.querySelectorAll('button,input').forEach(control=>control.disabled=true);el.querySelector('.fp').textContent='Đế tự đi kèm theo chậu';});
}
function syncLabor(){
  const actual=totals(),goi=actual.laborMode==='goi';$$('input[name=cm]').forEach(el=>el.checked=el.value===actual.laborMode);
  $('#cqWrap').hidden=goi;$('#cQty').value=fmtQ(totals().lanQty);$('#cPrice').value=fmtM(actual.laborUnitPrice??q.cong.price);$('#cpL').textContent=goi?'Công trọn gói':'Đơn giá công / cành';
}
function getCalcVoucherResult(c){
  if(!calcVoucher.selected||!V||!V.calculateVoucherDiscount)return null;
  const orderRange={min:c.sellMin??c.sell,max:c.sellMax??c.sell};
  return V.calculateVoucherDiscount(calcVoucher.selected,orderRange,{
    chosenDiscount:calcVoucher.chosenDiscount!==''?Number(calcVoucher.chosenDiscount):null,
    chosenPercent:calcVoucher.chosenPercent!==''?Number(calcVoucher.chosenPercent):null
  });
}
function renderVoucherApplyBox(){
  const box=$('#voucherApplyBox');if(!box)return;
  const v=calcVoucher.selected;
  if(v){
    const kind=v.discountKind||'fixed';
    const hasPctRange=kind==='percent'&&Number(v.percentMax||0)>Number(v.percentMin||0);
    const hasCashRange=kind!=='percent'&&Number(v.discountMax||0)>Number(v.discountMin||0);
    const kindLabel=v.discountKindLabel||(V?.voucherDiscountKinds?.[kind])||'';
    box.innerHTML=`<div class="vapply-head"><strong>Voucher áp dụng (đã gán khách)</strong><button type="button" class="btn" id="clearCalcVoucher" style="min-height:32px;padding:0 10px;font-size:12px">Gỡ mã</button></div>
      <div class="vapply-active">
        <div class="vapply-code-line"><b>${esc(v.code)}</b><span class="sm">${esc(v.voucherTypeName||'')}${v.programName?' · '+esc(v.programName):''}</span></div>
        <div>Khách được gán: <strong>${esc(v.customerName||'')}</strong> · ${esc(v.customerPhone||'')}${v.customerOrg?' · '+esc(v.customerOrg):''}</div>
        <div>${kindLabel?esc(kindLabel)+' · ':''}<strong>${esc(v.benefitSummary||'')}</strong></div>
        <div class="sm">${esc(v.orderRangeText||'')}${v.description?' · '+esc(v.description):''}</div>
        <div class="vapply-live" id="vapplyLive"></div>
        ${hasPctRange?`<div class="vapply-custom"><label style="margin:0;display:flex;align-items:center;gap:6px;flex:1"><span>Chốt % giảm (${v.percentMin}–${v.percentMax}%):</span><input class="f-in num" id="vapplyCustomPct" type="number" min="0" max="100" step="0.5" placeholder="Mặc định" value="${esc(calcVoucher.chosenPercent)}"></label></div>`:''}
        ${hasCashRange?`<div class="vapply-custom"><label style="margin:0;display:flex;align-items:center;gap:6px;flex:1"><span>Chốt tiền giảm (đ):</span><input class="f-in num" id="vapplyCustomCash" type="number" min="0" step="10000" placeholder="Mặc định" value="${esc(calcVoucher.chosenDiscount)}"></label></div>`:''}
        <div class="vapply-note">Lưu báo giá sẽ lưu kèm mã voucher này. Nhớ báo quản trị đánh dấu mã đã sử dụng sau khi chốt đơn.</div>
      </div>`;
    return;
  }
  const statusLabels=(V&&V.voucherIssuedStatuses)||{unused:'Chưa sử dụng',used:'Đã sử dụng',expired:'Hết hiệu lực'};
  let matchesHtml='';
  if(calcVoucher.loading){
    matchesHtml='<p class="sm">Đang tìm voucher đã cấp cho khách…</p>';
  }else if(calcVoucher.error){
    matchesHtml=`<p class="sm error" role="alert">${esc(calcVoucher.error)}</p>`;
  }else if(calcVoucher.searched){
    matchesHtml=calcVoucher.results.length
      ? `<div class="vapply-matches">${calcVoucher.results.map((item,idx)=>{
          const canApply=item.effectiveStatus==='unused'&&item.customerName&&item.customerPhone;
          return `<div class="vapply-item">
            <div>
              <b>${esc(item.code)}</b>
              <small>${esc(item.customerName||'')} · ${esc(item.customerPhone||'')}</small>
              <small>${esc(item.benefitSummary||'')}</small>
            </div>
            ${canApply?`<button type="button" class="btn pri" data-pick-calc-voucher="${idx}">Áp dụng</button>`:`<span class="sm">${esc(statusLabels[item.effectiveStatus]||item.effectiveStatus)}</span>`}
          </div>`;
        }).join('')}</div>`
      : '<p class="sm">Không tìm thấy mã voucher đã cấp khớp từ khóa.</p>';
  }
  box.innerHTML=`<div class="vapply-head"><strong>Áp dụng voucher đã gán khách</strong></div>
    <div class="vapply-row">
      <input class="f-in" id="calcVoucherQuery" type="search" placeholder="Nhập mã VO-..., SĐT hoặc tên khách" value="${esc(calcVoucher.query)}" aria-label="Tìm mã voucher áp dụng vào báo giá">
      <button type="button" class="btn" id="calcVoucherSearchBtn">Tìm mã</button>
    </div>
    ${matchesHtml}`;
}
function updateVoucherApplyStatus(c,vCalc){
  const live=$('#vapplyLive');if(!live||!calcVoucher.selected||!vCalc)return;
  if(!vCalc.eligible){
    live.classList.add('bad');
    live.textContent=vCalc.reason;
    return;
  }
  live.classList.remove('bad');
  if(vCalc.isGiftOnly){
    live.textContent='Đủ điều kiện áp dụng ưu đãi combo / quà tặng kèm đơn.';
  }else{
    live.textContent=`Được giảm: ${fmtRange(vCalc.discountMin,vCalc.discountMax)} → Còn thanh toán: ${fmtRange(vCalc.finalMin,vCalc.finalMax)}`;
  }
}
function attachVoucherToCalc(v,{jumpToCalc=false}={}){
  if(!v||!v.customerName||!v.customerPhone){toast('Chỉ áp dụng được voucher đã được gán thông tin người mua.');return;}
  if(v.effectiveStatus!=='unused'){toast('Mã voucher này không còn hiệu lực hoặc đã sử dụng.');return;}
  calcVoucher.selected=v;
  calcVoucher.chosenDiscount='';
  calcVoucher.chosenPercent='';
  calcVoucher.results=[];
  calcVoucher.searched=false;
  calcVoucher.error='';
  if(q&&!q.customer.trim()&&v.customerName){q.customer=v.customerName;if($('#cus'))$('#cus').value=q.customer;}
  renderVoucherApplyBox();
  update();
  if(jumpToCalc){switchView('calc');$('#slip')?.scrollIntoView({behavior:'smooth',block:'nearest'});}
  toast(`Đã áp dụng voucher ${v.code} của khách ${v.customerName}.`);
}
function clearCalcVoucher(){
  calcVoucher.selected=null;calcVoucher.chosenDiscount='';calcVoucher.chosenPercent='';calcVoucher.results=[];calcVoucher.searched=false;calcVoucher.error='';
  renderVoucherApplyBox();update();
}
async function searchCalcVouchers(){
  const qText=($('#calcVoucherQuery')?.value??calcVoucher.query).trim();
  calcVoucher.query=qText;
  if(!V?.hasValidLookupQuery(qText)){
    calcVoucher.error='Nhập ít nhất 3 ký tự mã voucher, tên khách hoặc 3 chữ số điện thoại.';
    calcVoucher.results=[];calcVoucher.searched=false;renderVoucherApplyBox();return;
  }
  calcVoucher.loading=true;calcVoucher.error='';renderVoucherApplyBox();
  try{
    const data=await api('/api/vouchers/lookup?q='+encodeURIComponent(qText));
    calcVoucher.results=Array.isArray(data.items)?data.items:[];
    calcVoucher.searched=true;
  }catch(e){calcVoucher.error=e.message;calcVoucher.results=[];}
  finally{calcVoucher.loading=false;renderVoucherApplyBox();}
}
function update(){
  if(!q)return;const c=totals();
  if(catalog.sharedDatabase)renderLines('base');
  for(const f of F){$('#sub-'+f.k).textContent=fmtM(c.sub[f.k])+' đ';$('#nv-'+f.k).textContent=fmtM(c.sub[f.k])+' đ';}
  $('#cQty').value=fmtQ(c.lanQty);
  const vCalc=getCalcVoucherResult(c);
  updateVoucherApplyStatus(c,vCalc);
  const voucherApplied=!!(vCalc&&vCalc.eligible&&!c.pricingError);
  const hasCashDiscount=voucherApplied&&!vCalc.isGiftOnly&&(vCalc.discountMin>0||vCalc.discountMax>0);
  const dispMin=hasCashDiscount?vCalc.finalMin:(c.sellMin??c.sell);
  const dispMax=hasCashDiscount?vCalc.finalMax:(c.sellMax??c.sell);
  const dispRange=dispMin!==dispMax;
  const sellText=dispRange?`${fmtM(dispMin)} – ${fmtM(dispMax)} <small>đ</small>`:`${fmtM(dispMin)} <small>đ</small>`;
  const mSellText=(dispRange?`${fmtM(dispMin)} – ${fmtM(dispMax)} đ`:`${fmtM(dispMin)} đ`)+(c.hasQuoteOnly?' + báo giá':'');
  if($('#sellLbl'))$('#sellLbl').textContent=hasCashDiscount?'Giá bán sau voucher':'Giá bán';
  const vNote=$('#sellVoucherNote');
  if(vNote){
    if(hasCashDiscount){
      vNote.hidden=false;
      vNote.textContent=`Trước voucher: ${fmtRange(vCalc.orderMin,vCalc.orderMax)} · Giảm ${calcVoucher.selected.code}: −${fmtRange(vCalc.discountMin,vCalc.discountMax)}`;
    }else if(voucherApplied&&vCalc.isGiftOnly){
      vNote.hidden=false;
      vNote.textContent=`Voucher ${calcVoucher.selected.code} · ${calcVoucher.selected.comboBenefit||calcVoucher.selected.benefitSummary}`;
    }else{
      vNote.hidden=true;vNote.textContent='';
    }
  }
  $('#sell').innerHTML=sellText+(c.hasQuoteOnly?' <small>+ báo giá riêng</small>':'');$('#sell').classList.toggle('is-range',!!(dispRange||c.hasQuoteOnly));$('#mSell').textContent=mSellText;
  $('#cost').textContent=c.costKnown===false?'Chưa đủ giá vốn':fmtM(c.cost)+' đ';
  const profMin=hasCashDiscount?(vCalc.finalMin-c.cost):c.profit;
  const profMax=hasCashDiscount?(vCalc.finalMax-c.cost):(c.profitMax??c.profit);
  const profRange=profMin!==profMax;
  $('#profit').textContent=c.costKnown===false?'Chưa đủ giá vốn':profRange?`${fmtM(profMin)} – ${fmtM(profMax)} đ`:fmtM(profMin)+' đ';
  $('#pmg').textContent=dispMin&&c.costKnown!==false&&!dispRange?'· '+(profMin/dispMin*100).toLocaleString('vi-VN',{maximumFractionDigits:1})+'% trên giá bán':'';
  $('#bars').innerHTML=F.map(f=>`<div class="bar"><span>${f.n}</span><s><i style="width:${c.cost?c.sub[f.k]/c.cost*100:0}%"></i></s><b>${fmtM(c.sub[f.k])}</b></div>`).join('');
  $('#formula').textContent=`${fmtM(c.cost)} đ × (1 + ${fmtQ(q.markup)}%) = ${fmtM(c.raw)} đ${q.round?' → làm tròn lên bội số '+fmtM(q.round)+' đ':''}.`;
  if(c.fixedTotal||c.isRange)$('#formula').textContent='Phần tính theo vốn và công '+fmtM(c.regularCost+c.laborCost)+' đ × (1 + '+fmtQ(q.markup)+'%) + phần giá bán trực tiếp '+fmtRange(c.fixedMinTotal??c.fixedTotal,c.fixedMaxTotal??c.fixedTotal)+' = '+fmtRange(c.rawMin??c.raw,c.rawMax??c.raw)+' trước làm tròn.'+(c.allFlowersIncludeLabor?' (Hoa đã bao gồm công cắm.)':'');
  if(c.recipePricing)$('#formula').textContent='Giá mẫu '+fmtM(c.recipePricing.basePrice)+' đ '+(c.recipePricing.adjustment>=0?'+ ':'− ')+fmtM(Math.abs(c.recipePricing.adjustment))+' đ phần thay đổi = '+fmtRange(c.sellMin??c.sell,c.sellMax??c.sell)+'. Khoản thay đổi gồm công và đế đi kèm.';
  if(c.pricingError){$('#formula').textContent=c.pricingError;$('#sell').textContent='Cần xem lại lựa chọn';$('#mSell').textContent='Cần xem lại';}
  $('#save').disabled=$('#mSave').disabled=!!c.pricingError||saving;
  $$('input[name=cm]').forEach(el=>el.disabled=!!q.recipeId);
  let detach=$('#detachRecipe');if(!detach){detach=document.createElement('button');detach.id='detachRecipe';detach.type='button';detach.className='btn';detach.textContent='Bỏ áp giá mẫu, tính theo thành phần';detach.onclick=()=>{delete q.recipeId;renderQuote();toast('Đã chuyển sang tính riêng theo thành phần.');};$('#formula').parentElement.append(detach);}detach.hidden=!q.recipeId;
  draftStore();
}
function renderQuote(){
  if(catalog.sharedDatabase)totals();
  P.groups.forEach(renderLines);syncLabor();$('#mk').value=fmtQ(q.markup);$('#roundLabel').textContent=q.round?'Làm tròn lên bội số '+fmtM(q.round)+' đ':'Không làm tròn';
  $('#cus').value=q.customer;$('#qn').value=q.name;$('#nt').value=q.note;renderVoucherApplyBox();update();
}
function productPriceText(p){if(P.selling.quoteOnly(p))return 'Liên hệ báo giá';if(P.selling.ranged(p))return fmtRange(p.salePriceMin,p.salePriceMax)+' / '+esc(p.unit)+' · Khung giá';if(P.selling.fixed(p))return fmtM(p.salePrice)+' đ / '+esc(p.unit)+' · Giá bán cố định';return fmtM(p.price)+' đ / '+esc(p.unit);}
function productCard(p){const tier=p.f==='chau'&&p.potTier&&PT?.potTiers?.[p.potTier]?PT.potTiers[p.potTier]:'';return `<article class="tile"><div class="pic">${thumb(p)}</div><span class="tn">${esc(p.name)}</span><span class="tp">${productPriceText(p)}</span><div class="product-meta">${[tier,p.color,p.size].filter(Boolean).map(esc).join(' · ')||'Chưa có quy cách bổ sung'}${p.description?`<details><summary>Mô tả / nhận biết</summary><p>${esc(p.description)}</p></details>`:''}${p.selectionGuide?`<details><summary>Gợi ý chọn</summary><p>${esc(p.selectionGuide)}</p></details>`:''}</div><button class="btn pri add-product" data-add="${esc(p.id)}">+ Thêm vào báo giá</button></article>`;}
function filteredProducts(group,search){const term=normalize(search);return validProducts().filter(p=>(!group||p.f===group)&&normalize([p.name,p.description,p.color,p.size,p.unit].join(' ')).includes(term));}
function renderProducts(){if(!catalog)return;const list=filteredProducts($('#productGroup').value,$('#productSearch').value);$('#productCount').textContent=list.length+' sản phẩm';$('#productGrid').innerHTML=list.map(productCard).join('')||'<p class="hempty">Không có sản phẩm phù hợp.</p>';}
function openModal(f){if(!catalog)return;modalGroup=f;modalFocus=document.activeElement;$('#mq').value='';$('#md').hidden=false;renderModal();$('#mq').focus();}
function closeModal(){$('#md').hidden=true;modalFocus?.focus();}
function renderModal(){
  if($('#md').hidden||!catalog)return;
  $('#tabs').innerHTML=P.groups.map(f=>`<button data-tab="${f}" class="${f===modalGroup?'on':''}">${FN[f].n}</button>`).join('');$('#mdT').textContent='Chọn '+FN[modalGroup].n.toLowerCase();
  const list=filteredProducts(modalGroup,$('#mq').value);$('#mbody').innerHTML=(window.LanSelectionGuidance?.guideFor(catalog.settings,modalGroup)?'<p class="notice">'+esc(window.LanSelectionGuidance.guideFor(catalog.settings,modalGroup))+'</p>':'')+(list.length?'<div class="tiles">'+list.map(productCard).join('')+'</div>':'<p class="hempty">Chưa có sản phẩm phù hợp. Admin có thể thêm trong mục Quản trị.</p>');
}
function addProduct(id){const p=validProducts().find(p=>p.id===id);if(!p)return;const lines=q.lines[p.f],existing=lines.find(l=>l.lid===id);
  if(catalog.sharedDatabase&&p.f==='base'){toast('Đế bắt buộc được tự thêm khi chọn đúng chậu.');return;}
  if(catalog.sharedDatabase&&p.f==='chau'){q.lines.chau=[{lid:p.id,name:p.name,unit:p.unit,price:p.price,img:p.img,qty:1}];renderQuote();toast('Đã chọn '+p.name);return;}
  if(existing){existing.qty=Math.min(10000,Number((existing.qty+P.selling.increment(p)).toFixed(6)));}else lines.push({lid:p.id,name:p.name,unit:p.unit,price:p.price,img:p.img,qty:P.selling.increment(p)});
  renderLines(p.f);update();toast('Đã thêm '+p.name);}
function resetQuote(){if(!catalog)return;q=P.blank(catalog.settings);calcVoucher.selected=null;calcVoucher.chosenDiscount='';calcVoucher.chosenPercent='';calcVoucher.results=[];calcVoucher.searched=false;calcVoucher.error='';renderQuote();toast('Đã bắt đầu báo giá mới.');}
function quoteValid(){const invalid=$('#calculatorView [aria-invalid="true"]');if(invalid){switchView('calc');invalid.reportValidity();invalid.focus();return false;}const result=totals();if(result.pricingError){toast(result.pricingError);return false;}return true;}
async function saveQuote(){
  if(!q||saving||!quoteValid())return;
  const payload={...q,revision:catalog.revision};
  if(calcVoucher.selected){
    const vCalc=getCalcVoucherResult(totals());
    if(!vCalc||!vCalc.eligible){toast(vCalc?.reason||'Voucher chưa đủ điều kiện áp dụng cho báo giá này.');return;}
    payload.voucherCode=calcVoucher.selected.code;
    if(calcVoucher.chosenDiscount!=='')payload.voucherAppliedDiscount=Number(calcVoucher.chosenDiscount);
    if(calcVoucher.chosenPercent!=='')payload.voucherAppliedPercent=Number(calcVoucher.chosenPercent);
  }
  saving=true;$('#save').disabled=$('#mSave').disabled=true;
  try{const h=await api('/api/quotes',{method:'POST',body:JSON.stringify(payload)});hist.unshift(h);renderHistory();toast('Đã lưu trên VPS: '+h.code);}
  catch(e){toast(e.message);}finally{saving=false;$('#save').disabled=$('#mSave').disabled=false;}
}
function filteredHistory(){const term=normalize($('#hq').value);return hist.filter(h=>normalize([h.code,h.customer,h.name,h.voucher?.code].join(' ')).includes(term));}
function renderHistory(){const list=filteredHistory();$('#hc').textContent='· '+hist.length+' bản';$('#hbody').innerHTML=list.length?'<div class="hl">'+list.map(h=>{const vLine=h.voucher?`<div class="sm">Voucher ${esc(h.voucher.code)} · ${h.voucher.isGiftOnly?esc(h.voucher.comboBenefit||h.voucher.benefitSummary):'Sau giảm: '+fmtRange(h.voucher.finalSellMin,h.voucher.finalSellMax)}</div>`:'';return `<article class="hi"><div><div class="code">${esc(h.code)}</div><div class="sm">${esc(fmtD(h.ts))}</div></div><div><strong>${esc(h.customer||'Khách lẻ')}</strong><div>${esc(h.name)}</div>${vLine}</div><div class="r"><div class="sm">Giá vốn</div>${h.costKnown===false?'Chưa đủ giá vốn':fmtM(h.cost)}</div><div class="r"><div class="sm">${h.voucher&&!h.voucher.isGiftOnly?'Sau voucher':'Giá bán'}</div><span class="sell">${h.voucher&&!h.voucher.isGiftOnly?fmtRange(h.voucher.finalSellMin,h.voucher.finalSellMax):(h.isRange?fmtM(h.sellMin)+' – '+fmtM(h.sellMax):fmtM(h.sell))}</span></div><div class="ha"><button class="btn" data-history="${h.id}">Tính lại</button><button class="btn" data-excel="${h.id}">Excel</button>${authenticated?`<button class="btn" data-delete-quote="${h.id}">Xóa</button>`:''}</div></article>`;}).join('')+'</div>':'<p class="hempty">Chưa có báo giá phù hợp. Báo giá được lưu chung trên VPS.</p>';}
function updateQuickSummary(){
  if(!catalog||!PT||!$('#qwResultTotal'))return;
  const w=PT.normalizeWholesale(catalog.settings?.wholesale),qe=PT.normalizeQuickEstimate(catalog.settings?.quickEstimate);
  const wCalc=PT.calculateWholesale({mode:quickState.wMode,regularQty:quickState.wRegular,yellowQty:quickState.wYellow},w);
  const pCalc=PT.calculateQuickPot({branches:quickState.pBranches,potTier:quickState.pTier,includeWood:quickState.pWood,includeDecorCombo:quickState.pDecor},qe);
  $('#qwResultMeta').textContent=`${quickState.wMode==='preorder'?'Sỉ đặt trước':'Sỉ tại cửa hàng'} · ${wCalc.totalQty} cành${wCalc.depositMin!=null?' · Cọc '+wCalc.depositPercent+'%: '+fmtRange(wCalc.depositMin,wCalc.depositMax):''}${!wCalc.meetsMinQty?' · Chưa đạt tối thiểu '+w.minPreorderQty+' cành':''}`;
  $('#qwResultTotal').textContent=wCalc.totalQty?fmtRange(wCalc.totalMin,wCalc.totalMax):'0 đ';
  $('#qpResultMeta').textContent=`${quickState.pBranches} cành (${fmtRange(pCalc.flowerMin,pCalc.flowerMax)}) + ${PT.potTiers[quickState.pTier]} (${fmtRange(pCalc.potMin,pCalc.potMax)})${quickState.pWood?' + Lũa':''}${quickState.pDecor?' + Combo decor':''}`;
  $('#qpResultTotal').textContent=fmtRange(pCalc.totalMin,pCalc.totalMax);
  $$('[data-qw-preset]').forEach(el=>el.classList.toggle('on',quickState.wRegular===Number(el.dataset.qwPreset)&&quickState.wYellow===0));
  $$('[data-qp-branches]').forEach(el=>el.classList.toggle('on',quickState.pBranches===Number(el.dataset.qpBranches)));
  $$('[data-qp-tier]').forEach(el=>el.classList.toggle('on',quickState.pTier===el.dataset.qpTier));
}
function renderQuickTables(){
  if(!catalog||!PT)return;
  const w=PT.normalizeWholesale(catalog.settings?.wholesale),qe=PT.normalizeQuickEstimate(catalog.settings?.quickEstimate);
  const yellowUnit=w.preorderBasePrice+w.yellowSurcharge;
  const wCond=[w.minPreorderDays!=null?`Đặt trước ≥ ${w.minPreorderDays} ngày`:'',w.minPreorderQty!=null?`Tối thiểu ${w.minPreorderQty} cành`:'',w.depositPercent!=null?`Cọc ${w.depositPercent}%`:''].filter(Boolean).join(' · ');
  $('#quickView').innerHTML=`<div class="page-heading"><div><h2>Tra nhanh giá sỉ & giá lên chậu</h2><p class="sm">Số liệu lấy trực tiếp từ bảng giá chung do admin thiết lập. Bấm Copy để gửi nhanh cho khách qua Zalo.</p></div></div>
  <div class="quick-sections">
   <section class="quick-card">
    <h3>1. Tra nhanh giá sỉ (cành trần)</h3>
    <p class="sm">Đặt trước: các màu ${fmtM(w.preorderBasePrice)} đ · cành vàng ${fmtM(yellowUnit)} đ${w.yellowSurcharge?' (phụ thu '+fmtM(w.yellowSurcharge)+' đ)':''}. Tại cửa hàng: ${fmtRange(w.walkinMinPrice,w.walkinMaxPrice)}/cành.${wCond?' · '+esc(wCond):''}</p>
    <div class="seg" role="radiogroup" aria-label="Hình thức sỉ"><label><input type="radio" name="qwMode" value="preorder" ${quickState.wMode==='preorder'?'checked':''}>Sỉ đặt trước</label><label><input type="radio" name="qwMode" value="walkin" ${quickState.wMode==='walkin'?'checked':''}>Sỉ tại cửa hàng</label></div>
    <div class="quick-presets">${PT.wholesalePresets.map(n=>`<button type="button" class="btn" data-qw-preset="${n}">${n} cành</button>`).join('')}</div>
    <div class="two"><label>Số cành các màu (trừ vàng)<input class="f-in num" id="qwRegular" type="number" min="0" max="100000" value="${quickState.wRegular}"></label><label>Số cành vàng<input class="f-in num" id="qwYellow" type="number" min="0" max="100000" value="${quickState.wYellow}"></label></div>
    <div class="quick-result"><div><div class="sm" id="qwResultMeta"></div><strong id="qwResultTotal"></strong></div><button type="button" class="btn pri" id="copyWholesale">Copy báo giá sỉ</button></div>
    <div class="quick-table-wrap"><table class="quick-matrix"><thead><tr><th>Số cành</th><th>Đặt trước · các màu</th><th>Đặt trước · cành vàng</th><th>Tại cửa hàng</th></tr></thead><tbody>${PT.wholesalePresets.map(n=>`<tr><td><b>${n.toLocaleString('vi-VN')} cành</b></td><td>${fmtM(n*w.preorderBasePrice)} đ</td><td>${fmtM(n*yellowUnit)} đ</td><td>${fmtRange(n*w.walkinMinPrice,n*w.walkinMaxPrice)}</td></tr>`).join('')}</tbody></table></div>
   </section>
   <section class="quick-card">
    <h3>2. Tra nhanh giá hoa lên chậu (Số cành × Cỡ chậu)</h3>
    <p class="sm">Hoa lên chậu: ${fmtRange(qe.flowerMinPrice,qe.flowerMaxPrice)}/cành · Lũa: ${fmtRange(qe.woodMinPrice,qe.woodMaxPrice)}/khúc · Combo trang trí: ${fmtRange(qe.decorComboMinPrice,qe.decorComboMaxPrice)}.</p>
    <div class="quick-presets">${PT.branchPresets.map(n=>`<button type="button" class="btn" data-qp-branches="${n}">${n} cành</button>`).join('')}</div>
    <div class="quick-presets">${PT.potTierOrder.map(k=>`<button type="button" class="btn" data-qp-tier="${k}">${PT.potTiers[k]} (${fmtRange(qe.potTiers[k].min,qe.potTiers[k].max)})</button>`).join('')}</div>
    <div class="two"><label class="chk"><input type="checkbox" id="qpWood" ${quickState.pWood?'checked':''}> Cộng khung lũa (${fmtRange(qe.woodMinPrice,qe.woodMaxPrice)})</label><label class="chk"><input type="checkbox" id="qpDecor" ${quickState.pDecor?'checked':''}> Cộng combo trang trí (${fmtRange(qe.decorComboMinPrice,qe.decorComboMaxPrice)})</label></div>
    <div class="quick-result"><div><div class="sm" id="qpResultMeta"></div><strong id="qpResultTotal"></strong></div><button type="button" class="btn pri" id="copyQuickPot">Copy báo giá ước tính</button></div>
    <div class="quick-table-wrap"><table class="quick-matrix"><thead><tr><th>Số cành</th><th>Tiền hoa</th>${PT.potTierOrder.map(k=>`<th>+ ${PT.potTiers[k]}</th>`).join('')}</tr></thead><tbody>${PT.branchPresets.map(n=>{const fMin=n*qe.flowerMinPrice,fMax=n*qe.flowerMaxPrice;return `<tr><td><b>${n} cành</b></td><td>${fmtRange(fMin,fMax)}</td>${PT.potTierOrder.map(k=>`<td>${fmtRange(fMin+qe.potTiers[k].min,fMax+qe.potTiers[k].max)}</td>`).join('')}</tr>`;}).join('')}</tbody></table></div>
   </section>
  </div>`;
  updateQuickSummary();
}
function exportQuotes(list){if(!list.length){toast('Chưa có báo giá để xuất.');return;}return exportLanQuotes(list,'Bao-gia-chau-lan-'+Date.now()+'.xlsx',toast);}
function loadResourceStyles(){
  if($('#resourcesStyle')?.sheet)return Promise.resolve();if(resourceStylesPromise)return resourceStylesPromise;
  resourceStylesPromise=new Promise((resolve,reject)=>{
    $('#resourcesStyle')?.remove();const css=document.createElement('link');css.id='resourcesStyle';css.rel='stylesheet';css.href='resources.css';
    css.onload=resolve;css.onerror=()=>{css.remove();reject(new Error('Chưa tải được giao diện hướng dẫn. Bấm thử lại.'));};document.head.appendChild(css);
  }).catch(e=>{resourceStylesPromise=null;throw e;});return resourceStylesPromise;
}
function ensureResources(){
  const styles=loadResourceStyles();
  if(resources)return styles.then(()=>resources);
  if(!resourcesPromise)resourcesPromise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src='resources.js';
    script.onload=()=>{try{
      if(!window.LanResources)throw new Error('Chưa mở được Cẩm nang và Mẫu chậu. Hãy tải lại trang.');
      resources=window.LanResources.create({getCatalog:()=>catalog,isAdmin:()=>authenticated,toast,navigate:switchView,applyTemplate:(recipe,template)=>{
        try{
          P.quoteFromCatalog(recipe,catalog);
          if(P.groups.some(f=>q.lines[f].length)&&!confirm('Thay bản đang soạn bằng mẫu “'+template.name+'”? Thông tin khách và ghi chú sẽ được giữ lại.'))return false;
          q=alignDraft({...recipe,customer:q.customer,note:q.note}).fresh;renderQuote();switchView('calc');window.scrollTo({top:0,behavior:'smooth'});toast('Đã áp dụng mẫu '+template.name+' theo bảng giá hiện tại.');return true;
        }catch(e){toast(e.message);return false;}
      }});resolve(resources);
    }catch(e){script.remove();reject(e);}};
    script.onerror=()=>{script.remove();reject(new Error('Chưa mở được Cẩm nang và Mẫu chậu. Bấm thử lại. Nếu vừa cập nhật ứng dụng, hãy khởi động lại máy chủ rồi tải lại trang.'));};document.head.appendChild(script);
  }).catch(e=>{resourcesPromise=null;throw e;});
  return Promise.all([styles,resourcesPromise]).then(([,module])=>module);
}
function showResources(next){
  const root=$(next==='admin'?'#resourcesAdmin':next==='guides'?'#guidesView':'#templatesView');
  root.innerHTML='<p class="hint">Đang tải phần nội dung…</p>';
  ensureResources().then(module=>{if(next==='admin')module.renderAdmin();else return module.show(next);}).catch(e=>{
    root.replaceChildren();const p=document.createElement('p');p.className='hint error';p.textContent=e.message;
    const retry=document.createElement('button');retry.className='btn';retry.textContent='Thử tải lại';retry.onclick=()=>showResources(next);root.append(p,retry);
  });
}
function switchView(next){
  if(next==='admin'&&catalog?.centralAdmin){window.location.assign(catalog.customerOrigin+'/quan-tri');return;}
  view=next;$('#calculatorView').hidden=next!=='calc';$('#quickView').hidden=next!=='quick';$('#vouchersView').hidden=next!=='vouchers';$('#productsView').hidden=next!=='products';$('#templatesView').hidden=next!=='templates';$('#guidesView').hidden=next!=='guides';$('#adminView').hidden=next!=='admin';$('#fnav').hidden=next!=='calc';$('#mbar').hidden=next!=='calc';
  $$('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===next);b.setAttribute('aria-current',b.dataset.view===next?'page':'false');});
  if(next==='admin')renderAdmin();if(next==='products')renderProducts();if(next==='quick')renderQuickTables();
  if(next==='vouchers'){renderVouchersShell();loadVouchers();}
  if(next==='guides'||next==='templates')showResources(next);
}
function fmtVoucherDate(iso){if(!iso)return 'Không giới hạn';const d=new Date(iso);return Number.isNaN(d.getTime())?'—':d.toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});}
function renderVouchersShell(){
  const root=$('#vouchersView');
  if(root.dataset.ready==='1'){renderVoucherResults();return;}
  root.dataset.ready='1';
  root.innerHTML=`<div class="page-heading"><div><h2>Tra cứu voucher khách hàng</h2><p class="sm">Tra theo mã voucher, tên khách hàng hoặc số điện thoại. Chỉ xem thông tin và tình trạng sử dụng.</p></div><button type="button" class="btn" id="voucherRefresh">Làm mới</button></div>
  <div class="vl-toolbar">
    <form class="vl-search-row" id="voucherSearchForm">
      <input class="f-in" id="voucherQuery" type="search" placeholder="Nhập mã voucher, tên khách hoặc SĐT…" aria-label="Tìm mã voucher, tên khách hoặc số điện thoại" value="${esc(voucherState.q)}">
      <button type="submit" class="btn pri">Tra cứu</button>
      <button type="button" class="btn" id="voucherClear" hidden>Xóa</button>
    </form>
    <div class="vl-chips" id="voucherStatusChips" role="group" aria-label="Lọc tình trạng voucher">
      <button type="button" class="btn on" data-vstatus="all">Tất cả <span id="vc-all">0</span></button>
      <button type="button" class="btn" data-vstatus="unused">Chưa sử dụng <span id="vc-unused">0</span></button>
      <button type="button" class="btn" data-vstatus="used">Đã sử dụng <span id="vc-used">0</span></button>
      <button type="button" class="btn" data-vstatus="expired">Hết hiệu lực <span id="vc-expired">0</span></button>
    </div>
  </div>
  <div class="vl-meta-bar"><span id="voucherResultMeta">Đang tải danh sách voucher…</span><span>Cấp mã và đổi trạng thái thực hiện tại trang quản trị</span></div>
  <div id="voucherResults"></div>`;
  renderVoucherResults();
}
function renderVoucherResults(){
  const clearBtn=$('#voucherClear');if(clearBtn)clearBtn.hidden=!voucherState.q.trim();
  const c=voucherState.counts||{all:0,unused:0,used:0,expired:0};
  for(const k of ['all','unused','used','expired']){const el=$('#vc-'+k);if(el)el.textContent=String(c[k]||0);}
  $$('[data-vstatus]').forEach(b=>b.classList.toggle('on',b.dataset.vstatus===voucherState.status));
  const meta=$('#voucherResultMeta'),box=$('#voucherResults');if(!meta||!box)return;
  if(voucherState.loading){meta.textContent='Đang tra cứu voucher…';if(!voucherState.loaded)box.innerHTML='<p class="hint">Đang tải dữ liệu voucher từ máy chủ…</p>';return;}
  if(voucherState.error){meta.textContent='Chưa tra cứu được';box.innerHTML=`<p class="hint error" role="alert">${esc(voucherState.error)}</p>`;return;}
  const statusLabels=(V&&V.voucherIssuedStatuses)||{unused:'Chưa sử dụng',used:'Đã sử dụng',expired:'Hết hiệu lực'};
  if(voucherState.queryRequired){
    meta.textContent='Hệ thống hiện có '+(c.all||0)+' mã voucher ('+(c.unused||0)+' chưa sử dụng)';
    box.innerHTML=`<div class="vl-empty">${voucherState.q.trim()?'Nhập ít nhất 3 ký tự mã voucher, tên khách hoặc 3 chữ số điện thoại để tra cứu.':'Nhập mã voucher, tên khách hàng hoặc số điện thoại vào ô trên để kiểm tra tình trạng sử dụng.'}</div>`;
    return;
  }
  meta.textContent=voucherState.truncated
    ? `Hiển thị ${voucherState.items.length} / ${voucherState.total} voucher khớp “${voucherState.q.trim()}” — nhập thêm ký tự để lọc chính xác hơn`
    : `Tìm thấy ${voucherState.items.length} voucher khớp “${voucherState.q.trim()}”`;
  if(!voucherState.items.length){
    box.innerHTML=`<div class="vl-empty">Không tìm thấy mã voucher khớp với “${esc(voucherState.q.trim())}”. Hãy kiểm tra lại mã, số điện thoại hoặc chọn bộ lọc “Tất cả”.</div>`;
    return;
  }
  box.innerHTML=`<div class="vl-grid">${voucherState.items.map((v,idx)=>{
    const tel=(v.customerPhone||'').replace(/[^\d+]/g,'');
    const kindLabel=v.discountKindLabel||(V?.voucherDiscountKinds?.[v.discountKind||'fixed'])||'';
    const canApply=v.effectiveStatus==='unused'&&v.customerName&&v.customerPhone;
    return `<article class="vl-card">
      <div class="vl-card-head">
        <div>
          <div class="vl-code">${esc(v.code)}</div>
          <div class="vl-type">${esc(v.voucherTypeName||'')}</div>
          ${v.programName?`<div class="vl-prog">${esc(v.programName)}</div>`:''}
        </div>
        <span class="vl-status ${esc(v.effectiveStatus)}">${esc(statusLabels[v.effectiveStatus]||v.effectiveStatus)}</span>
      </div>
      <div>
        ${kindLabel?`<div class="vl-kind">${esc(kindLabel)}</div>`:''}
        <div class="vl-benefit">${esc(v.benefitSummary||'')}</div>
        <div class="vl-cond">${esc(v.orderRangeText||'')}</div>
        ${v.description?`<div class="vl-desc">${esc(v.description)}</div>`:''}
      </div>
      <div class="vl-info">
        <div class="vl-info-row"><span>Khách hàng</span><strong>${esc(v.customerName||'')}</strong></div>
        <div class="vl-info-row"><span>Số điện thoại</span>${tel?`<a href="tel:${esc(tel)}">${esc(v.customerPhone)}</a>`:`<strong>${esc(v.customerPhone||'—')}</strong>`}</div>
        ${v.customerOrg?`<div class="vl-info-row"><span>Đơn vị / công ty</span><strong>${esc(v.customerOrg)}</strong></div>`:''}
        <div class="vl-info-row"><span>Hạn sử dụng</span><strong>${esc(fmtVoucherDate(v.expiresAt))}</strong></div>
        ${v.usedAt?`<div class="vl-info-row"><span>Đã sử dụng lúc</span><strong>${esc(fmtD(v.usedAt))}${v.usedOrderCode?' · '+esc(v.usedOrderCode):''}</strong></div>`:''}
      </div>
      <div class="vl-card-foot">
        ${canApply?`<button type="button" class="btn pri" data-apply-voucher="${idx}">Áp dụng vào báo giá</button>`:''}
        <button type="button" class="btn" data-copy-voucher="${idx}">Copy thông tin mã</button>
      </div>
    </article>`;
  }).join('')}</div>`;
}
async function loadVouchers(){
  voucherState.loading=true;voucherState.error='';renderVoucherResults();
  try{
    const sp=new URLSearchParams();
    if(voucherState.q.trim())sp.set('q',voucherState.q.trim());
    if(voucherState.status&&voucherState.status!=='all')sp.set('status',voucherState.status);
    const data=await api('/api/vouchers/lookup?'+sp.toString());
    voucherState.items=Array.isArray(data.items)?data.items:[];
    voucherState.counts=data.counts||{all:voucherState.items.length,unused:0,used:0,expired:0};
    voucherState.queryRequired=!!data.queryRequired;
    voucherState.truncated=!!data.truncated;
    voucherState.total=Number(data.total||voucherState.items.length);
    voucherState.loaded=true;
  }catch(e){voucherState.error=e.message;}
  finally{voucherState.loading=false;renderVoucherResults();}
}
function groupOptions(selected='lan'){return P.groups.map(f=>`<option value="${f}" ${selected===f?'selected':''}>${FN[f].n}</option>`).join('');}
function renderAdmin(){
  if(!catalog)return;
  $('#resourcesAdmin').hidden=!authenticated;resources?.renderAdmin();
  if(!authenticated){$('#adminBody').innerHTML=`<form id="loginForm" class="admin-panel login-panel"><h2>Đăng nhập quản trị</h2><p class="sm">Quản lý bảng giá, sản phẩm và thông số tính tiền.</p><label>Mật khẩu<input class="f-in" id="loginPassword" type="password" autocomplete="current-password" required></label><button class="btn pri">Đăng nhập</button><p class="form-msg" id="loginMessage" role="status"></p></form>`;return;}
  const s=catalog.settings;
  $('#adminBody').innerHTML=`<div class="admin-top"><p>Thay đổi được lưu trên VPS và dùng chung cho mọi máy.${catalog.updatedAt?'':' Giá khởi tạo là giá ví dụ; hãy cập nhật theo cửa hàng.'}</p><button class="btn" id="logout">Đăng xuất</button></div>
    <p style="margin-bottom:16px"><button class="btn" id="openContentAdmin">Hướng dẫn & mẫu chậu ↓</button></p>
    <div class="admin-columns"><section class="admin-panel"><h2>Sản phẩm & thành phần</h2><div class="admin-tools"><input class="f-in" id="adminSearch" placeholder="Tìm tên sản phẩm…" aria-label="Tìm sản phẩm trong admin"><button class="btn pri" id="newProduct">+ Thêm</button></div><div id="adminList"></div></section>
    <section class="admin-panel" id="productEditor"><p class="sm">Chọn một sản phẩm để sửa hoặc bấm “+ Thêm”.</p></section></div>
    <div class="admin-columns"><form class="admin-panel" id="settingsForm"><h2>Thông số tính giá</h2>
      <label>Tên cửa hàng / ứng dụng<input class="f-in" id="settingName" value="${esc(s.shopName)}" maxlength="100" required></label>
      <div class="two"><label>Công cắm / cành (đ)<input class="f-in" id="settingLabor" inputmode="numeric" value="${fmtM(s.laborPerPlant)}" required></label><label>Công trọn gói (đ)<input class="f-in" id="settingPackage" inputmode="numeric" value="${fmtM(s.laborPackage)}" required></label></div>
      <div class="two"><label>Tỷ lệ cộng trên giá vốn (%)<input class="f-in" id="settingMarkup" inputmode="decimal" value="${fmtQ(s.markup)}" required></label><label>Bước làm tròn lên (đ)<input class="f-in" id="settingRound" inputmode="numeric" value="${fmtM(s.round)}" required></label></div>
      <p class="sm">Bước làm tròn 0 = không làm tròn. Công theo cây dựa trên tổng số cành hoa đã chọn. Công trọn gói áp dụng một lần cho cả chậu.</p>
      <button class="btn pri">Lưu thông số</button><p class="form-msg" id="settingsMessage" role="status"></p></form>
    <form class="admin-panel" id="passwordForm"><h2>Đổi mật khẩu admin</h2><label>Mật khẩu hiện tại<input class="f-in" id="oldPassword" type="password" autocomplete="current-password" required></label><label>Mật khẩu mới<input class="f-in" id="newPassword" type="password" autocomplete="new-password" minlength="4" maxlength="200" required></label><label>Nhập lại mật khẩu mới<input class="f-in" id="repeatPassword" type="password" autocomplete="new-password" minlength="4" required></label><button class="btn pri">Đổi mật khẩu</button><p class="form-msg" id="passwordMessage" role="status"></p></form></div>`;
  adminDirty=false;editingId=null;renderAdminList();
  if(!resources)showResources('admin');
}
function renderAdminList(){const term=normalize($('#adminSearch').value);const products=catalog.products.filter(p=>normalize(p.name).includes(term));$('#adminList').innerHTML=products.map(p=>`<button class="admin-item" data-edit="${esc(p.id)}"><span><strong>${esc(p.name)}</strong><small>${FN[p.f].n} · ${esc(p.unit)}${p.active?'':' · Đang ẩn'}</small></span><b>${fmtM(p.price)} đ</b></button>`).join('')||'<p class="sm">Chưa có sản phẩm.</p>';}
function editProduct(id){
  const p=catalog.products.find(p=>p.id===id)||{id:'',f:'lan',name:'',unit:'cành',price:0,img:'',description:'',color:'',size:'',active:true};editingId=p.id;
  $('#productEditor').innerHTML=`<form id="productForm"><h2>${p.id?'Sửa sản phẩm':'Thêm sản phẩm'}</h2><label>Tên sản phẩm<input class="f-in" id="editName" value="${esc(p.name)}" maxlength="150" required></label><div class="two"><label>Nhóm<select class="f-in" id="editGroup">${groupOptions(p.f)}</select></label><label>Đơn vị tính<input class="f-in" id="editUnit" value="${esc(p.unit)}" maxlength="30" required></label></div><label>Đơn giá vốn (đ)<input class="f-in" id="editPrice" value="${fmtM(p.price)}" inputmode="numeric" required></label>
    <label>Link ảnh<input class="f-in" id="editImage" type="url" value="${esc(p.img)}" placeholder="https://…" maxlength="2000"></label><p class="sm">Dán link ảnh trực tiếp từ dịch vụ lưu ảnh, hoặc link Google Drive đã bật “Bất kỳ ai có đường liên kết”. Link trang bài đăng có thể không hiện ảnh.</p><div class="image-preview" id="editPreview">${thumb(p)}</div><p class="sm">Ảnh chỉ được tải từ link; ứng dụng không nhận tải ảnh lên.</p>
    <div class="two"><label>Màu sắc<input class="f-in" id="editColor" value="${esc(p.color)}" maxlength="80"></label><label>Quy cách / kích thước<input class="f-in" id="editSize" value="${esc(p.size)}" maxlength="150" placeholder="VD: 2 cành, chậu 30 cm"></label></div><label>Mô tả / dấu hiệu nhận biết<textarea class="f-in" id="editDescription" rows="4" maxlength="2000">${esc(p.description)}</textarea></label><label class="chk"><input id="editActive" type="checkbox" ${p.active?'checked':''}> Hiện cho sale</label><div class="frow"><button class="btn pri">Lưu sản phẩm</button>${p.id?'<button type="button" class="btn" id="deleteProduct">Xóa sản phẩm</button>':''}</div><p class="form-msg" id="productMessage" role="status"></p></form>`;
  $('#editName').focus();
}
function applyCatalog(next){const {fresh,removed}=alignWith(next);catalog=next;q=fresh;$('#sec-tt').hidden=!!next.sharedDatabase;$('[data-go="tt"]').hidden=!!next.sharedDatabase;$('#shopTitle').textContent=next.settings.shopName;document.title=next.settings.shopName;const mark=$('.top .mark');if(mark){let logoUrl='';try{logoUrl=P.imageUrl(next.settings.shopLogo||'');if(logoUrl.startsWith('/')&&next.sharedDatabase)logoUrl=next.customerOrigin+logoUrl;}catch{}mark.innerHTML=logoUrl?`<img src="${esc(logoUrl)}" alt="${esc(next.settings.shopName)}" style="width:100%;height:100%;object-fit:contain;padding:4px">`:ICON.lan;}renderQuote();renderProducts();renderModal();if(view==='quick')renderQuickTables();resources?.catalogChanged();return removed;}
function alignWith(next){const old=catalog;catalog=next;const result=alignDraft(q);catalog=old;return result;}
async function persistCatalog(next){
  const saved=await api('/api/admin/catalog',{method:'PUT',body:JSON.stringify({...next,revision:catalog.revision})});applyCatalog(saved);adminDirty=false;
  updateDirty();$('#sync').textContent='Đã lưu bảng giá chung · phiên bản '+saved.revision;return saved;
}
async function refresh(){
  if(loading)return;
  if(view==='admin'&&hasUnsavedChanges()&&!confirm('Tải lại sẽ bỏ phần chỉnh sửa chưa lưu. Tiếp tục?'))return;
  resources?.discardChanges();
  loading=true;$('#refreshData').disabled=true;$('#sync').textContent='Đang tải dữ liệu…';
  try{
    const [next,quotes,session]=await Promise.all([api('/api/catalog'),api('/api/quotes'),api('/api/admin/session')]);
    if(!q){let draft;try{draft=JSON.parse(localStorage.getItem('lanq.v2.draft'));}catch{}catalog=next;q=alignDraft(draft).fresh;}
    const previous=catalog?.revision,removed=applyCatalog(next);hist=quotes;authenticated=session.authenticated;renderHistory();
    $('#sync').textContent='Bảng giá chung · phiên bản '+catalog.revision;$('#connectionError').hidden=true;
    $('#appNav').hidden=false;switchView(view);$('#appLoading').hidden=true;
    if(catalog.centralAdmin&&['#admin','#quan-tri'].includes(window.location.hash))switchView('admin');
    if(removed.length)toast('Đã bỏ '+removed.length+' sản phẩm không còn bán khỏi bản đang soạn.');else if(previous&&previous!==next.revision)toast('Đã áp dụng bảng giá mới cho báo giá đang soạn.');
  }catch(e){$('#sync').textContent='Chưa kết nối được VPS';$('#connectionError').hidden=false;$('#connectionError').textContent=e.message;$('#appLoading').textContent='Chưa tải được dữ liệu. Bấm “Cập nhật bảng giá” để thử lại.';}
  finally{loading=false;$('#refreshData').disabled=false;}
}
document.addEventListener('input',e=>{
  const t=e.target;
  if(t.closest('#adminBody')&&t.closest('form')){t.closest('form').dataset.dirty='true';updateDirty();}
  if(t.hasAttribute('data-qty')){
    const line=t.closest('.ln'),f=line.dataset.f,l=q.lines[f][Number(line.dataset.i)];
    try{const n=decimal(t.value,'Số lượng',10000);if(!P.selling.validQuantity(lineProduct(l),n))throw new Error('Nhập đúng bước số lượng và đơn vị bán.');if(n<=0)throw new Error('Số lượng phải lớn hơn 0. Dùng nút × để xóa sản phẩm.');if(catalog.sharedDatabase&&f==='chau'&&n!==1)throw new Error('Mỗi cấu hình chỉ có một chậu.');l.qty=n;t.setCustomValidity('');t.removeAttribute('aria-invalid');line.querySelector('.tt').textContent=formatLineTotal(l);update();}
    catch(err){t.setCustomValidity(err.message);t.setAttribute('aria-invalid','true');}return;
  }
  if(t.id==='qwRegular'){quickState.wRegular=Math.max(0,Math.floor(Number(t.value)||0));updateQuickSummary();return;}
  if(t.id==='qwYellow'){quickState.wYellow=Math.max(0,Math.floor(Number(t.value)||0));updateQuickSummary();return;}
  if(t.id==='voucherQuery'){voucherState.q=t.value;clearTimeout(voucherState.timer);voucherState.timer=setTimeout(loadVouchers,220);return;}
  if(t.id==='calcVoucherQuery'){calcVoucher.query=t.value;return;}
  if(t.id==='vapplyCustomPct'){calcVoucher.chosenPercent=t.value;update();return;}
  if(t.id==='vapplyCustomCash'){calcVoucher.chosenDiscount=t.value;update();return;}
  if(['cus','qn','nt'].includes(t.id)){q[{cus:'customer',qn:'name',nt:'note'}[t.id]]=t.value;update();}
  if(t.id==='productSearch'||t.id==='productGroup')renderProducts();
  if(t.id==='mq')renderModal();if(t.id==='hq')renderHistory();if(t.id==='adminSearch')renderAdminList();
  if(t.id==='editImage'){try{const img=P.imageUrl(t.value);$('#editPreview').innerHTML=thumb({img,f:$('#editGroup').value,name:$('#editName').value});}catch{message('#productMessage','Link ảnh cần bắt đầu bằng http:// hoặc https://.',true);}}
});
document.addEventListener('change',e=>{const t=e.target;
  if(t.name==='cm'&&q){q.cong.mode=t.value;q.cong.price=t.value==='goi'?catalog.settings.laborPackage:catalog.settings.laborPerPlant;syncLabor();update();}
  if(t.name==='qwMode'){quickState.wMode=t.value;updateQuickSummary();return;}
  if(t.id==='qpWood'){quickState.pWood=t.checked;updateQuickSummary();return;}
  if(t.id==='qpDecor'){quickState.pDecor=t.checked;updateQuickSummary();return;}
  if(t.id==='productGroup')renderProducts();
  if(t.id==='editGroup')$('#editUnit').value=FN[t.value].u;
});
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.view){if(b.dataset.view===view)return;if(view==='admin'&&hasUnsavedChanges()&&b.dataset.view!=='admin'&&!confirm('Rời quản trị sẽ bỏ phần chỉnh sửa chưa lưu. Tiếp tục?'))return;adminDirty=false;resources?.discardChanges();switchView(b.dataset.view);return;}
  if(b.dataset.add){addProduct(b.dataset.add);return;}
  if(b.dataset.pick){openModal(b.dataset.pick);return;}
  if(b.dataset.tab){modalGroup=b.dataset.tab;renderModal();return;}
  if(b.dataset.go){$('#sec-'+b.dataset.go).scrollIntoView({behavior:'smooth'});return;}
  if(b.dataset.branchPreset){const line=b.closest('.ln'),f=line.dataset.f,i=Number(line.dataset.i);q.lines[f][i].qty=Number(b.dataset.branchPreset);renderLines(f);update();return;}
  if(b.dataset.qwPreset){quickState.wRegular=Number(b.dataset.qwPreset);quickState.wYellow=0;if($('#qwRegular'))$('#qwRegular').value=String(quickState.wRegular);if($('#qwYellow'))$('#qwYellow').value='0';updateQuickSummary();return;}
  if(b.dataset.qpBranches){quickState.pBranches=Number(b.dataset.qpBranches);updateQuickSummary();return;}
  if(b.dataset.qpTier){quickState.pTier=b.dataset.qpTier;updateQuickSummary();return;}
  if(b.dataset.vstatus){voucherState.status=b.dataset.vstatus;loadVouchers();return;}
  if(b.id==='voucherRefresh'){loadVouchers();return;}
  if(b.id==='voucherClear'){voucherState.q='';if($('#voucherQuery'))$('#voucherQuery').value='';loadVouchers();return;}
  if(b.id==='calcVoucherSearchBtn'){searchCalcVouchers();return;}
  if(b.id==='clearCalcVoucher'){clearCalcVoucher();return;}
  if(b.dataset.pickCalcVoucher!==undefined){const item=calcVoucher.results[Number(b.dataset.pickCalcVoucher)];if(item)attachVoucherToCalc(item);return;}
  if(b.dataset.applyVoucher!==undefined){const v=voucherState.items[Number(b.dataset.applyVoucher)];if(v)attachVoucherToCalc(v,{jumpToCalc:true});return;}
  if(b.dataset.copyVoucher!==undefined){const v=voucherState.items[Number(b.dataset.copyVoucher)];if(!v)return;const labels=(V&&V.voucherIssuedStatuses)||{unused:'Chưa sử dụng',used:'Đã sử dụng',expired:'Hết hiệu lực'};const text=`Voucher: ${v.code} (${labels[v.effectiveStatus]||v.effectiveStatus})${v.programName?'\nChương trình: '+v.programName:''}\nKhách: ${v.customerName} · ${v.customerPhone}${v.customerOrg?' · '+v.customerOrg:''}\nƯu đãi: ${v.benefitSummary} (${v.orderRangeText})${v.description?'\nThể lệ: '+v.description:''}`;navigator.clipboard?.writeText(text).then(()=>toast('Đã sao chép thông tin voucher để dán vào đơn / báo admin.'),()=>toast('Không sao chép tự động được; hãy chọn tay.'));return;}
  if(b.id==='copyWholesale'&&PT&&catalog){const w=PT.normalizeWholesale(catalog.settings?.wholesale),c=PT.calculateWholesale({mode:quickState.wMode,regularQty:quickState.wRegular,yellowQty:quickState.wYellow},w);const text=`Báo giá sỉ hoa lan (${c.mode==='preorder'?'Đặt trước':'Tại cửa hàng'}):\n- Tổng: ${c.totalQty} cành (${c.regularQty} cành các màu, ${c.yellowQty} cành vàng)\n- Tiền hàng dự kiến: ${fmtRange(c.totalMin,c.totalMax)}${c.depositMin!=null?'\n- Đặt cọc ('+c.depositPercent+'%): '+fmtRange(c.depositMin,c.depositMax):''}\n(Chưa gồm chậu, trang trí và phí vận chuyển)`;navigator.clipboard?.writeText(text).then(()=>toast('Đã sao chép báo giá sỉ để gửi khách.'),()=>toast('Không sao chép tự động được; hãy chọn tay.'));return;}
  if(b.id==='copyQuickPot'&&PT&&catalog){const qe=PT.normalizeQuickEstimate(catalog.settings?.quickEstimate),c=PT.calculateQuickPot({branches:quickState.pBranches,potTier:quickState.pTier,includeWood:quickState.pWood,includeDecorCombo:quickState.pDecor},qe);const text=`Báo giá ước tính chậu hoa lan:\n- ${c.branches} cành hoa lên chậu: ${fmtRange(c.flowerMin,c.flowerMax)}\n- ${PT.potTiers[quickState.pTier]}: ${fmtRange(c.potMin,c.potMax)}${quickState.pWood?'\n- Lũa (1 khúc): '+fmtRange(c.woodMin,c.woodMax):''}${quickState.pDecor?'\n- Combo trang trí: '+fmtRange(c.decorMin,c.decorMax):''}\n=> Tổng ước tính: ${fmtRange(c.totalMin,c.totalMax)} (chưa gồm phí vận chuyển, chốt theo thực tế)`;navigator.clipboard?.writeText(text).then(()=>toast('Đã sao chép báo giá ước tính để gửi khách.'),()=>toast('Không sao chép tự động được; hãy chọn tay.'));return;}
  if(b.dataset.st||b.hasAttribute('data-remove')){
    const line=b.closest('.ln'),f=line.dataset.f,i=Number(line.dataset.i),l=q.lines[f][i];
    if(b.hasAttribute('data-remove'))q.lines[f].splice(i,1);else{l.qty=Math.max(0,Math.min(catalog.sharedDatabase&&f==='chau'?1:10000,Number((l.qty+Number(b.dataset.st)*P.selling.increment(lineProduct(l))).toFixed(6))));if(!l.qty)q.lines[f].splice(i,1);}
    renderLines(f);update();return;
  }
  if(b.dataset.history){const h=hist.find(h=>h.id===b.dataset.history);if(!h)return;if(q&&P.groups.some(f=>q.lines[f].length)&&!confirm('Thay bản đang soạn bằng báo giá này và áp dụng bảng giá hiện tại?'))return;const result=alignDraft(h);q=result.fresh;renderQuote();switchView('calc');window.scrollTo({top:0,behavior:'smooth'});toast('Đang tính lại theo bảng giá hiện tại'+(result.removed.length?'; đã bỏ sản phẩm ngừng bán.':'.'));return;}
  if(b.dataset.excel){const h=hist.find(h=>h.id===b.dataset.excel);if(h)exportQuotes([h]);return;}
  if(b.dataset.edit){if($('#productForm')?.dataset.dirty&&!confirm('Bỏ thay đổi sản phẩm chưa lưu để mở sản phẩm khác?'))return;editProduct(b.dataset.edit);updateDirty();return;}
  if(b.dataset.deleteQuote&&confirm('Xóa báo giá này khỏi lịch sử chung?')){try{await api('/api/admin/quotes/'+b.dataset.deleteQuote,{method:'DELETE'});hist=hist.filter(h=>h.id!==b.dataset.deleteQuote);renderHistory();toast('Đã xóa báo giá.');}catch(err){toast(err.message);}return;}
  if(b.id==='newProduct'){if($('#productForm')?.dataset.dirty&&!confirm('Bỏ thay đổi sản phẩm chưa lưu để thêm sản phẩm?'))return;editProduct('');updateDirty();}
  if(b.id==='openContentAdmin')$('#resourcesAdmin').scrollIntoView({behavior:'smooth',block:'start'});
  if(b.id==='logout'){if(hasUnsavedChanges()&&!confirm('Đăng xuất sẽ bỏ phần chỉnh sửa chưa lưu. Tiếp tục?'))return;try{await api('/api/admin/logout',{method:'POST',body:'{}'});authenticated=false;adminDirty=false;resources?.discardChanges();renderAdmin();renderHistory();}catch(err){toast(err.message);}}
  if(b.id==='deleteProduct'&&editingId&&confirm('Xóa sản phẩm này? Báo giá cũ vẫn giữ nguyên thông tin.')){
    b.disabled=true;try{await persistCatalog({...catalog,products:catalog.products.filter(p=>p.id!==editingId)});renderAdminList();$('#productEditor').innerHTML='<p class="sm">Đã xóa sản phẩm. Chọn sản phẩm khác để sửa.</p>';editingId=null;updateDirty();toast('Đã xóa sản phẩm.');}catch(err){message('#productMessage',err.message,true);b.disabled=false;}
  }
});
document.addEventListener('submit',async e=>{
  const form=e.target;
  if(form.id==='voucherSearchForm'){e.preventDefault();clearTimeout(voucherState.timer);voucherState.q=$('#voucherQuery')?.value||'';loadVouchers();return;}
  if(!form.closest('#adminBody'))return;e.preventDefault();const button=form.querySelector('button[type="submit"],button:not([type])');if(button.disabled)return;button.disabled=true;
  try{
    if(form.id==='loginForm'){await api('/api/admin/login',{method:'POST',body:JSON.stringify({password:$('#loginPassword').value})});authenticated=true;renderAdmin();renderHistory();}
    if(form.id==='productForm'){
      const product={id:editingId||'p_'+(window.crypto?.randomUUID?.().replace(/-/g,'')||Date.now().toString(36)+Math.random().toString(36).slice(2)),f:$('#editGroup').value,name:$('#editName').value,unit:$('#editUnit').value,price:money($('#editPrice').value),img:P.imageUrl($('#editImage').value),color:$('#editColor').value,size:$('#editSize').value,description:$('#editDescription').value,active:$('#editActive').checked};
      const products=catalog.products.filter(p=>p.id!==product.id);products.push(product);await persistCatalog({...catalog,products});renderAdminList();editProduct(product.id);updateDirty();toast('Đã lưu sản phẩm trên VPS.');
    }
    if(form.id==='settingsForm'){
      const settings={shopName:$('#settingName').value,markup:decimal($('#settingMarkup').value,'Tỷ lệ cộng',1000),round:money($('#settingRound').value,'Bước làm tròn'),laborPerPlant:money($('#settingLabor').value,'Công mỗi cây'),laborPackage:money($('#settingPackage').value,'Công trọn gói')};
      await persistCatalog({...catalog,settings});delete form.dataset.dirty;updateDirty();message('#settingsMessage','Đã lưu và áp dụng cho báo giá đang soạn.');
    }
    if(form.id==='passwordForm'){
      if($('#newPassword').value!==$('#repeatPassword').value)throw new Error('Hai lần nhập mật khẩu mới chưa khớp.');
      await api('/api/admin/password',{method:'PUT',body:JSON.stringify({currentPassword:$('#oldPassword').value,newPassword:$('#newPassword').value})});form.reset();delete form.dataset.dirty;updateDirty();message('#passwordMessage','Đã đổi mật khẩu admin.');
    }
  }catch(err){const targets={loginForm:'#loginMessage',productForm:'#productMessage',settingsForm:'#settingsMessage',passwordForm:'#passwordMessage'};message(targets[form.id],err.message,true);}
  finally{if(button.isConnected)button.disabled=false;}
});
$('#refreshData').onclick=refresh;$('#reset').onclick=()=>{if(q&&P.groups.some(f=>q.lines[f].length)&&!confirm('Bỏ bản đang soạn để tạo báo giá mới?'))return;resetQuote();};
$('#save').onclick=$('#mSave').onclick=saveQuote;
$('#xl').onclick=()=>{if(!q||!quoteValid())return;try{const current=P.quoteFromCatalog(q,catalog);let voucherSnap=null;if(calcVoucher.selected){const vCalc=getCalcVoucherResult(current);if(vCalc&&vCalc.eligible)voucherSnap={code:calcVoucher.selected.code,voucherTypeName:calcVoucher.selected.voucherTypeName,programName:calcVoucher.selected.programName,customerName:calcVoucher.selected.customerName,customerPhone:calcVoucher.selected.customerPhone,benefitSummary:calcVoucher.selected.benefitSummary,comboBenefit:calcVoucher.selected.comboBenefit,discountMin:vCalc.discountMin,discountMax:vCalc.discountMax,finalSellMin:vCalc.finalMin,finalSellMax:vCalc.finalMax,isGiftOnly:vCalc.isGiftOnly};}exportQuotes([{...current,...(voucherSnap?{voucher:voucherSnap}:{}),code:'BAN-NHAP',ts:Date.now()}]);}catch(e){toast(e.message);}};
$('#mXl').onclick=()=>$('#xl').click();$('#xall').onclick=()=>exportQuotes(filteredHistory());
$('#mGo').onclick=()=>$('#slip').scrollIntoView({behavior:'smooth'});
$('#mdX').onclick=$('#mDone').onclick=closeModal;$('#md').onclick=e=>{if(e.target.id==='md')closeModal();};
document.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&document.activeElement?.id==='calcVoucherQuery'){e.preventDefault();searchCalcVouchers();return;}
  if($('#md').hidden)return;if(e.key==='Escape'){closeModal();return;}
  if(e.key==='Tab'){const focusable=$$('#md button, #md input, #md summary').filter(el=>!el.disabled&&el.getClientRects().length);const first=focusable[0],last=focusable[focusable.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
});
window.addEventListener('beforeunload',e=>{if(hasUnsavedChanges()){e.preventDefault();e.returnValue='';}});
refresh();
}
