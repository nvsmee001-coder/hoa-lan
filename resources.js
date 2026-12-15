/* Module nội dung tải theo nhu cầu; chỉ gửi mẫu sang bộ tính qua callback rõ ràng. */
'use strict';
window.LanResources={create:function(bridge){
  const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],P=window.LanPricing;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normalize=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase();
  const money=n=>Math.round(n||0).toLocaleString('vi-VN')+' đ';
  const groups={lan:'Hoa lan',chau:'Chậu / bình',tt:'Lưu trữ · đã gộp công',go:'Gỗ / lũa',decor:'Cây lá phụ & decor',base:'Đế chậu'};
  const categories={'nhan-biet':'Nhận biết','cham-soc':'Chăm sóc','ky-thuat':'Kỹ thuật ghép chậu','phoi-mau':'Phối màu','tu-van':'Tư vấn khách','phong-thuy':'Phong thủy / quan niệm'};
  const state={guides:null,templates:null,guideId:null,templateId:null,optional:new Set(),guideSearch:'',category:'',templateSearch:'',occasion:'',budget:'',adminKind:'guides',adminData:null,editId:null,dirty:false};
  let adminEpoch=0;
  const publicRequests={};
  async function api(route,options={}){const res=await fetch(route,{...options,headers:{'Content-Type':'application/json'}});let data;try{data=await res.json();}catch{throw new Error('Chưa tải được nội dung từ VPS.');}if(!res.ok)throw new Error(data.error||'Chưa thực hiện được yêu cầu.');return data;}
  function image(url,name,fallback='Chưa có ảnh'){
    let safe='';try{safe=P.imageUrl(url||'');if(safe.startsWith('/')&&bridge.getCatalog().sharedDatabase)safe=bridge.getCatalog().customerOrigin+safe;}catch{}
    return safe?`<div class="res-picture"><img src="${esc(safe)}" alt="${esc(name)}" loading="lazy" referrerpolicy="no-referrer"></div>`:`<div class="res-picture"><span class="res-picture-placeholder">${esc(fallback)}</span></div>`;
  }
  function categoryOptions(value,all=false){return (all?'<option value="">Tất cả chủ đề</option>':'')+Object.entries(categories).map(([id,label])=>`<option value="${id}" ${id===value?'selected':''}>${label}</option>`).join('');}
  function statusOptions(value){return `<option value="draft" ${value==='draft'?'selected':''}>Lưu nháp (sale chưa thấy)</option><option value="published" ${value==='published'?'selected':''}>Hiện cho sale</option>`;}
  function statusLabel(item){return item.status==='published'?'Đang hiện':'Bản nháp';}
  function editorMessage(text,bad=false){const el=$('#rEditorMessage');if(el){el.textContent=text;el.classList.toggle('error',bad);}else bridge.toast(text);}
  function errorPanel(kind,message){return `<div class="res-error"><p>${esc(message)}</p><button class="btn" data-r-action="reload" data-r-kind="${kind}">Thử tải lại</button></div>`;}
  async function loadPublic(kind,force=false){
    if(state[kind]&&!force)return state[kind];
    if(publicRequests[kind])return publicRequests[kind];
    publicRequests[kind]=api('/api/'+kind).then(data=>{state[kind]=data;return data;}).finally(()=>{delete publicRequests[kind];});return publicRequests[kind];
  }
  async function show(kind,force=false){
    const container=$(kind==='guides'?'#guidesView':'#templatesView');
    if(!state[kind]||force)container.innerHTML='<p class="hint">Đang tải nội dung…</p>';
    try{await loadPublic(kind,force);if(kind==='guides')renderGuides();else renderTemplates();}
    catch(e){container.innerHTML=errorPanel(kind,e.message);}
  }
  function renderGuides(){
    const selected=state.guides?.items.find(g=>g.id===state.guideId);
    if(selected){renderGuide(selected);return;}state.guideId=null;
    $('#guidesView').innerHTML=`<div class="res-heading"><div><h2>Cẩm nang cho sale</h2><p>Hướng dẫn ngắn về nhận biết, chăm sóc, ghép chậu và tư vấn. Nội dung được cửa hàng cập nhật.</p></div><button class="btn" data-r-action="reload" data-r-kind="guides">Tải lại hướng dẫn</button></div><div class="res-toolbar"><input class="f-in" id="rGuideSearch" aria-label="Tìm hướng dẫn" placeholder="Tìm nội dung cần tra cứu…" value="${esc(state.guideSearch)}"><select class="f-in" id="rGuideCategory" aria-label="Chủ đề hướng dẫn">${categoryOptions(state.category,true)}</select></div><p class="res-count" id="rGuideCount"></p><div class="res-grid" id="rGuideList"></div>`;renderGuideList();
  }
  function renderGuideList(){
    const term=normalize(state.guideSearch),list=state.guides.items.filter(g=>(!state.category||g.category===state.category)&&normalize(g.title+' '+g.summary+' '+g.body).includes(term));
    $('#rGuideCount').textContent=list.length+' hướng dẫn';
    $('#rGuideList').innerHTML=list.map(g=>`<article class="res-card">${g.img?image(g.img,g.title):''}<span class="res-badge">${categories[g.category]}</span><h3>${esc(g.title)}</h3><p>${esc(g.summary)}</p><button class="btn" data-r-action="guide" data-r-id="${g.id}">Đọc hướng dẫn</button></article>`).join('')||'<p class="hempty">Chưa có hướng dẫn phù hợp.</p>';
  }
  function renderGuide(g){
    const sources=g.sources.filter(url=>{try{return ['http:','https:'].includes(new URL(url).protocol);}catch{return false;}});
    $('#guidesView').innerHTML=`<article class="res-detail" tabindex="-1"><button class="btn ghost" data-r-action="guides-back">← Danh sách hướng dẫn</button><h2>${esc(g.title)}</h2><span class="res-badge">${categories[g.category]}</span><p class="res-lead">${esc(g.summary)}</p>${g.img?image(g.img,g.title):''}<div class="res-prose">${esc(g.body)}</div><div class="res-sources">${g.updatedAt?'<p class="sm">Cửa hàng cập nhật: '+esc(new Date(g.updatedAt).toLocaleDateString('vi-VN'))+'</p>':''}${sources.length?'<h3>Nguồn tham khảo</h3><ul>'+sources.map(url=>`<li><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(new URL(url).hostname)} ↗</a></li>`).join('')+'</ul>':'<p class="sm">Nội dung hướng dẫn và quy ước tư vấn của cửa hàng.</p>'}</div></article>`;
  }
  function resolveTemplate(template,selection){
    const catalog=bridge.getCatalog(),products=new Map(catalog.products.map(p=>[p.id,p]));
    const draft=P.blank(catalog.settings);draft.name=template.name;draft.cong.mode=template.laborMode;
    if(catalog.centralAdmin)draft.recipeId=template.id;
    const rows=template.lines.map(l=>({line:l,product:products.get(l.productId),chosen:l.required||(selection?selection.has(l.productId):products.get(l.productId)?.active===true)}));
    const missing=rows.filter(r=>r.chosen&&(!r.product||!r.product.active));
    for(const r of rows)if(r.chosen&&r.product?.active)draft.lines[r.product.f].push({lid:r.product.id,qty:r.line.qty});
    let quote=null,problem='';
    if(missing.length)problem='Có thành phần đã bị ẩn hoặc xóa. Admin cần thay thành phần trong mẫu.';
    else try{quote=P.quoteFromCatalog(draft,catalog);}catch(e){problem=e.message;}
    if(!template.lines.some(l=>l.required&&products.get(l.productId)?.f==='lan')||!template.lines.some(l=>l.required&&products.get(l.productId)?.f==='chau')){quote=null;problem='Mẫu cần hoa và chậu là thành phần bắt buộc. Admin cần kiểm tra lại.';}
    return {rows,quote,problem};
  }
  function renderTemplates(){
    const selected=state.templates?.items.find(t=>t.id===state.templateId);
    if(selected){renderTemplate(selected);return;}state.templateId=null;
    const occasions=[...new Set(state.templates.items.map(t=>t.occasion).filter(Boolean))];if(state.occasion&&!occasions.includes(state.occasion))state.occasion='';
    $('#templatesView').innerHTML=`<div class="res-heading"><div><h2>Mẫu chậu & thành phần</h2><p>Xem cách chuẩn bị, chọn phụ kiện rồi chủ động chuyển mẫu sang tab Tính giá.</p></div><button class="btn" data-r-action="reload" data-r-kind="templates">Tải lại mẫu</button></div><div class="res-toolbar"><input class="f-in" id="rTemplateSearch" aria-label="Tìm mẫu chậu" placeholder="Tìm tên mẫu, màu sắc…" value="${esc(state.templateSearch)}"><select class="f-in" id="rOccasion" aria-label="Dịp sử dụng"><option value="">Tất cả mục đích</option>${occasions.map(o=>`<option value="${esc(o)}" ${o===state.occasion?'selected':''}>${esc(o)}</option>`).join('')}</select><select class="f-in" id="rBudget" aria-label="Ngân sách"><option value="">Mọi mức giá</option>${[['low','Dưới 1 triệu'],['mid','1–2 triệu'],['high','2–5 triệu'],['large','Từ 5 triệu']].map(([id,label])=>`<option value="${id}" ${state.budget===id?'selected':''}>${label}</option>`).join('')}</select></div><p class="res-count" id="rTemplateCount"></p><div class="res-grid" id="rTemplateList"></div>`;renderTemplateList();
  }
  function renderTemplateList(){
    const term=normalize(state.templateSearch),list=state.templates.items.map(t=>({t,...resolveTemplate(t)})).filter(({t,quote})=>{
      const price=quote?.sell;return (!state.occasion||t.occasion===state.occasion)&&normalize(t.name+' '+t.colors+' '+t.description).includes(term)&&(!state.budget||(price!=null&&({low:price<1e6,mid:price>=1e6&&price<2e6,high:price>=2e6&&price<5e6,large:price>=5e6}[state.budget])));
    });
    $('#rTemplateCount').textContent=list.length+' mẫu · Giá gồm các phụ kiện tùy chọn còn bán trong mẫu.';
    $('#rTemplateList').innerHTML=list.map(({t,quote})=>`<article class="res-card">${image(t.img,t.name,t.verified?'Mẫu của cửa hàng':'Mẫu tham khảo')}<span class="res-badge ${t.verified?'':'res-muted-badge'}">${bridge.getCatalog().centralAdmin?'Mẫu dùng chung':t.verified?'Vựa đã xác nhận':'Chưa được vựa xác nhận'}</span><h3>${esc(t.name)}</h3><p>${esc([t.occasion,t.colors].filter(Boolean).join(' · '))}</p><div class="res-price">${quote?money(quote.sell):'Cần cập nhật thành phần'}</div><p>${esc(t.description)}</p><button class="btn" data-r-action="template" data-r-id="${t.id}">Xem thành phần & hướng dẫn</button></article>`).join('')||'<p class="hempty">Chưa có mẫu phù hợp.</p>';
  }
  function renderTemplate(t){
    $('#templatesView').innerHTML=`<article class="res-detail" tabindex="-1"><button class="btn ghost" data-r-action="templates-back">← Danh sách mẫu chậu</button><h2>${esc(t.name)}</h2><span class="res-badge">${bridge.getCatalog().centralAdmin?'Mẫu dùng chung với cửa hàng':t.verified?'Vựa đã xác nhận định mức':'Mẫu minh họa · chưa được vựa xác nhận'}</span><p class="res-lead">${esc(t.description)}</p>${t.img?image(t.img,t.name):''}${t.notes?'<div class="res-note">'+esc(t.notes)+'</div>':''}<h3>Thành phần của mẫu</h3><p class="sm">Thành phần bắt buộc được giữ sẵn. Bỏ chọn các phụ kiện tùy chọn nếu không cần.</p><div class="res-parts" id="rTemplateParts"></div><div id="rTemplateTotal" role="status" aria-live="polite"></div><h3>Chuẩn bị & thực hiện</h3><div class="res-prose">${esc(t.steps||'Cửa hàng chưa bổ sung hướng dẫn riêng cho mẫu này.')}</div><div class="res-actions"><button class="btn pri" id="rApplyTemplate" data-r-action="apply">Áp dụng vào Tính giá</button><button class="btn" data-r-action="open-care">Tra cứu cẩm nang</button></div><p class="sm">Chỉ khi bấm áp dụng, mẫu mới thay bản đang soạn trong tab Tính giá.</p></article>`;renderTemplateParts(t);
  }
  function renderTemplateParts(t){
    const result=resolveTemplate(t,state.optional);
    $('#rTemplateParts').innerHTML=result.rows.map(({line,product,chosen})=>`<label class="res-part"><input type="checkbox" data-r-option="${line.productId}" ${chosen?'checked':''} ${line.required?'disabled':''} aria-label="${esc(product?.name||line.productId)}"><span>${esc(product?.name||'Sản phẩm đã xóa: '+line.productId)}<small>${line.qty.toLocaleString('vi-VN')} ${esc(product?.unit||'')} · ${line.required?'Bắt buộc':'Tùy chọn'}${product&&!product.active?' · Đã ẩn':''}</small></span><b>${product?money((P.selling.fixed(product)?product.salePrice:product.price)*line.qty):'Chưa có giá'}</b></label>`).join('');
    $('#rTemplateTotal').innerHTML=result.quote?`<p class="sm">Công ${t.laborMode==='goi'?'trọn gói':'theo số cành'}: ${money(result.quote.sub.cong)}</p><div class="res-price">Giá dự kiến: ${money(result.quote.sell)}</div><p class="sm">Theo bảng giá phiên bản ${bridge.getCatalog().revision}; chưa tính chi phí ngoài danh sách.</p>`:`<p class="res-note error">${esc(result.problem)}</p>`;
    $('#rApplyTemplate').disabled=!result.quote;
  }
  function discardChanges(){state.dirty=false;state.editId=null;}
  function renderAdmin(){
    const root=$('#resourcesAdmin');
    if(!bridge.isAdmin()){root.innerHTML='';state.adminData=null;state.editId=null;state.dirty=false;adminEpoch++;return;}
    root.innerHTML=`<section class="admin-panel resources"><div class="res-heading"><div><h2>Hướng dẫn & mẫu chậu</h2><p>Biên tập nội dung riêng; thay đổi ở đây không sửa bảng giá hay báo giá.</p></div></div><div class="res-admin-tabs"><button class="btn ${state.adminKind==='guides'?'selected':''}" data-r-action="admin-kind" data-r-kind="guides">Sửa cẩm nang</button><button class="btn ${state.adminKind==='templates'?'selected':''}" data-r-action="admin-kind" data-r-kind="templates">Sửa mẫu chậu</button></div><div id="rAdminContent"><p class="sm">Chọn “Sửa cẩm nang” hoặc “Sửa mẫu chậu” để tải danh sách.</p></div></section>`;
    if(state.adminData)renderAdminContent();
  }
  async function loadAdmin(kind){
    if(!bridge.isAdmin())return;
    if(state.dirty&&!confirm('Bỏ phần nội dung chưa lưu để tải danh sách?'))return;
    const epoch=++adminEpoch;state.adminKind=kind;state.dirty=false;state.editId=null;state.adminData=null;renderAdmin();
    $('#rAdminContent').innerHTML='<p class="hint">Đang tải danh sách quản trị…</p>';
    try{const data=await api('/api/admin/'+kind);if(epoch!==adminEpoch)return;state.adminData=data;renderAdminContent();}
    catch(e){if(epoch===adminEpoch)$('#rAdminContent').innerHTML=errorPanel('admin-'+kind,e.message);}
  }
  function renderAdminContent(){
    $('#rAdminContent').innerHTML=`<div class="res-toolbar"><input class="f-in" id="rAdminSearch" placeholder="Tìm nội dung…" aria-label="Tìm nội dung trong quản trị"><button class="btn pri" data-r-action="new">+ Thêm ${state.adminKind==='guides'?'hướng dẫn':'mẫu'}</button><button class="btn" data-r-action="admin-reload">Tải lại danh sách</button></div><div class="res-admin-grid"><div class="res-admin-list" id="rAdminList"></div><div id="rAdminEditor"><p class="sm">Chọn nội dung để sửa hoặc tạo mới.</p></div></div>`;renderAdminList();
  }
  function renderAdminList(){
    const term=normalize($('#rAdminSearch')?.value||'');
    $('#rAdminList').innerHTML=state.adminData.items.filter(i=>normalize(i.title||i.name).includes(term)).map(i=>`<button class="res-list-item ${state.editId===i.id?'selected':''}" data-r-action="edit" data-r-id="${i.id}"><strong>${esc(i.title||i.name)}</strong><small>${statusLabel(i)}${state.adminKind==='templates'?(i.verified?' · Đã xác nhận':' · Tham khảo'):''}</small></button>`).join('')||'<p class="sm">Chưa có nội dung phù hợp.</p>';
  }
  function imageEditor(url){return `<label>Link ảnh minh họa<input class="f-in" id="rEditImage" type="url" value="${esc(url)}" maxlength="2000" placeholder="https://…"></label><div class="res-preview-image" id="rImagePreview">${url?image(url,'Ảnh minh họa'):''}</div><p class="sm">Chỉ lưu đường link; bạn có thể dùng link ảnh trực tiếp hoặc Google Drive công khai.</p>`;}
  function edit(id){
    if(state.dirty&&!confirm('Bỏ phần nội dung chưa lưu để mở mục khác?'))return;
    state.editId=id;state.dirty=false;const item=state.adminData.items.find(i=>i.id===id);
    if(state.adminKind==='guides'){
      const g=item||{title:'',category:'nhan-biet',summary:'',body:'',img:'',sources:[],status:'draft'};
      $('#rAdminEditor').innerHTML=`<form class="res-editor" id="rGuideForm"><h3>${id?'Sửa hướng dẫn':'Thêm hướng dẫn'}</h3><label>Tiêu đề<input class="f-in" id="rEditTitle" value="${esc(g.title)}" maxlength="150" required></label><div class="two"><label>Chủ đề<select class="f-in" id="rEditCategory">${categoryOptions(g.category)}</select></label><label>Trạng thái<select class="f-in" id="rEditStatus">${statusOptions(g.status)}</select></label></div><label>Tóm tắt<textarea class="f-in" id="rEditSummary" rows="2" maxlength="400">${esc(g.summary)}</textarea></label><label>Nội dung hướng dẫn<textarea class="f-in res-body-input" id="rEditBody" rows="12" maxlength="12000" required>${esc(g.body)}</textarea></label><p class="sm">Nhập văn bản thường, xuống dòng để chia đoạn. Nội dung hiển thị đúng chữ bạn nhập.</p>${imageEditor(g.img)}<label>Nguồn tham khảo (mỗi dòng một link, tối đa 8)<textarea class="f-in" id="rEditSources" rows="3">${esc(g.sources.join('\n'))}</textarea></label>${editorActions(id)}</form>`;
    }else{
      const t=item||{name:'',occasion:'',colors:'',description:'',steps:'',notes:'',img:'',verified:false,status:'draft',laborMode:'canh',lines:[]};
      $('#rAdminEditor').innerHTML=`<form class="res-editor" id="rTemplateForm"><h3>${id?'Sửa mẫu chậu':'Thêm mẫu chậu'}</h3><label>Tên mẫu<input class="f-in" id="rEditName" value="${esc(t.name)}" maxlength="150" required></label><div class="two"><label>Mục đích / dịp tặng<input class="f-in" id="rEditOccasion" value="${esc(t.occasion)}" maxlength="100"></label><label>Màu sắc<input class="f-in" id="rEditColors" value="${esc(t.colors)}" maxlength="100"></label></div><label>Mô tả<textarea class="f-in" id="rEditDescription" rows="2" maxlength="2000">${esc(t.description)}</textarea></label>${imageEditor(t.img)}<div class="two"><label>Trạng thái<select class="f-in" id="rEditStatus">${statusOptions(t.status)}</select></label><label>Cách tính công<select class="f-in" id="rEditLabor"><option value="canh" ${t.laborMode==='canh'?'selected':''}>Theo số cây</option><option value="goi" ${t.laborMode==='goi'?'selected':''}>Trọn gói</option></select></label></div><label class="chk"><input type="checkbox" id="rEditVerified" ${t.verified?'checked':''}> Vựa đã kiểm tra chậu, vật tư và định mức</label><h3>Danh sách thành phần</h3><p class="sm">Chọn sản phẩm từ bảng giá. Hoa và chậu cần được đánh dấu bắt buộc khi hiện cho sale.</p><div id="rComponentRows">${t.lines.map(componentRow).join('')}</div><button type="button" class="btn" data-r-action="add-row">+ Thêm thành phần</button><div class="res-note" id="rRecipePreview"></div><label>Chuẩn bị / các bước thực hiện<textarea class="f-in" id="rEditSteps" rows="6" maxlength="6000">${esc(t.steps)}</textarea></label><label>Lưu ý khi chọn và giao mẫu<textarea class="f-in" id="rEditNotes" rows="4" maxlength="2000">${esc(t.notes)}</textarea></label>${editorActions(id)}</form>`;
      if(!t.lines.length)appendRow();recipePreview();
    }
    renderAdminList();$('#rAdminEditor input')?.focus();
  }
  function editorActions(id){return `<div class="res-actions"><button type="submit" class="btn pri">Lưu ${state.adminKind==='guides'?'hướng dẫn':'mẫu chậu'}</button><button type="button" class="btn" data-r-action="cancel-edit">Đóng</button>${id?'<button type="button" class="btn" data-r-action="delete">Xóa</button>':''}</div><p class="res-editor-message" id="rEditorMessage" role="status"></p>`;}
  function componentRow(line={productId:'',qty:1,required:true}){
    const products=bridge.getCatalog().products,missing=line.productId&&!products.some(p=>p.id===line.productId);
    return `<div class="res-component"><label>Sản phẩm<select class="f-in" data-r-product required><option value="">Chọn sản phẩm</option>${missing?`<option value="${esc(line.productId)}" selected>Đã xóa: ${esc(line.productId)}</option>`:''}${Object.entries(groups).map(([f,label])=>`<optgroup label="${label}">${products.filter(p=>p.f===f).map(p=>`<option value="${p.id}" ${p.id===line.productId?'selected':''}>${esc(p.name)} · ${esc(p.unit)}${p.active?'':' (đã ẩn)'}</option>`).join('')}</optgroup>`).join('')}</select></label><label>Số lượng<input class="f-in" type="number" min="0.000001" max="10000" step="any" data-r-qty value="${line.qty}" required></label><button type="button" class="btn" data-r-action="remove-row" aria-label="Xóa thành phần">×</button><label class="chk"><input type="checkbox" data-r-required ${line.required?'checked':''}> Bắt buộc trong mẫu</label></div>`;
  }
  function appendRow(){if($$('#rComponentRows .res-component').length>=60){bridge.toast('Mỗi mẫu dùng tối đa 60 thành phần.');return;}$('#rComponentRows').insertAdjacentHTML('beforeend',componentRow());}
  function readLines(){return $$('#rComponentRows .res-component').map(row=>({productId:row.querySelector('[data-r-product]').value,qty:Number(row.querySelector('[data-r-qty]').value),required:row.querySelector('[data-r-required]').checked}));}
  function recipePreview(){
    if(!$('#rRecipePreview'))return;
    try{const t={name:$('#rEditName').value,laborMode:$('#rEditLabor').value,lines:readLines()};const r=resolveTemplate(t);$('#rRecipePreview').textContent=r.quote?'Giá xem trước (gồm phụ kiện tùy chọn): '+money(r.quote.sell):r.problem;}
    catch{$('#rRecipePreview').textContent='Điền đủ thành phần để xem giá dự kiến.';}
  }
  async function saveItems(items){
    const data=await api('/api/admin/'+state.adminKind,{method:'PUT',body:JSON.stringify({revision:state.adminData.revision,items})});
    state.adminData=data;state[state.adminKind]=null;state.dirty=false;return data;
  }
  async function save(form){
    const button=form.querySelector('[type=submit]');if(button.disabled)return;button.disabled=true;
    editorMessage('Đang lưu nội dung…');
    try{
      const id=state.editId||'r_'+(window.crypto?.randomUUID?.().replace(/-/g,'')||Date.now().toString(36)+Math.random().toString(36).slice(2));
      let item={id,status:$('#rEditStatus').value,img:$('#rEditImage').value,updatedAt:state.adminData.items.find(i=>i.id===id)?.updatedAt||0};
      if(state.adminKind==='guides')item={...item,title:$('#rEditTitle').value,category:$('#rEditCategory').value,summary:$('#rEditSummary').value,body:$('#rEditBody').value,sources:$('#rEditSources').value.split('\n').map(s=>s.trim()).filter(Boolean)};
      else item={...item,name:$('#rEditName').value,occasion:$('#rEditOccasion').value,colors:$('#rEditColors').value,description:$('#rEditDescription').value,steps:$('#rEditSteps').value,notes:$('#rEditNotes').value,laborMode:$('#rEditLabor').value,verified:$('#rEditVerified').checked,lines:readLines()};
      const items=state.adminData.items.filter(i=>i.id!==id);items.push(item);await saveItems(items);state.editId=id;edit(id);editorMessage('Đã lưu trên VPS. '+(item.status==='published'?'Sale thấy sau khi tải lại nội dung.':'Nội dung đang ở bản nháp.'));
    }catch(e){editorMessage(e.message,true);}finally{if(button.isConnected)button.disabled=false;}
  }
  document.addEventListener('input',e=>{
    const t=e.target;if(!t.closest('.resources'))return;
    if(t.closest('#rGuideForm,#rTemplateForm'))state.dirty=true;
    if(t.id==='rGuideSearch'){state.guideSearch=t.value;renderGuideList();}
    if(t.id==='rTemplateSearch'){state.templateSearch=t.value;renderTemplateList();}
    if(t.id==='rAdminSearch')renderAdminList();
    if(t.closest('#rComponentRows')||t.id==='rEditName')recipePreview();
    if(t.id==='rEditImage')$('#rImagePreview').innerHTML=t.value?image(t.value,'Ảnh xem trước'):'';
  });
  document.addEventListener('change',e=>{
    const t=e.target;if(!t.closest('.resources'))return;
    if(t.closest('#rGuideForm,#rTemplateForm'))state.dirty=true;
    if(t.id==='rGuideCategory'){state.category=t.value;renderGuideList();}
    if(t.id==='rOccasion'){state.occasion=t.value;renderTemplateList();}
    if(t.id==='rBudget'){state.budget=t.value;renderTemplateList();}
    if(t.hasAttribute('data-r-option')){if(t.checked)state.optional.add(t.dataset.rOption);else state.optional.delete(t.dataset.rOption);renderTemplateParts(state.templates.items.find(i=>i.id===state.templateId));}
    if(t.closest('#rComponentRows')||t.id==='rEditLabor')recipePreview();
  });
  document.addEventListener('submit',e=>{if(!e.target.matches('#rGuideForm,#rTemplateForm'))return;e.preventDefault();save(e.target);});
  document.addEventListener('click',async e=>{
    const b=e.target.closest('[data-r-action]');if(!b)return;const action=b.dataset.rAction,id=b.dataset.rId,kind=b.dataset.rKind;
    if(action==='guide'){state.guideId=id;renderGuides();$('#guidesView article')?.focus();}
    if(action==='guides-back'){state.guideId=null;renderGuides();}
    if(action==='template'){state.templateId=id;const t=state.templates.items.find(i=>i.id===id);state.optional=new Set(t.lines.filter(l=>!l.required&&bridge.getCatalog().products.some(p=>p.id===l.productId&&p.active)).map(l=>l.productId));renderTemplates();$('#templatesView article')?.focus();}
    if(action==='templates-back'){state.templateId=null;renderTemplates();}
    if(action==='reload'){if(kind.startsWith('admin-'))loadAdmin(kind.slice(6));else show(kind,true);}
    if(action==='open-care')bridge.navigate('guides');
    if(action==='apply'){const t=state.templates.items.find(i=>i.id===state.templateId);const r=resolveTemplate(t,state.optional);if(r.quote)bridge.applyTemplate(r.quote,t);else bridge.toast(r.problem);}
    if(action==='admin-kind')loadAdmin(kind);
    if(action==='admin-reload')loadAdmin(state.adminKind);
    if(action==='edit')edit(id);
    if(action==='new')edit('');
    if(action==='cancel-edit'){if(state.dirty&&!confirm('Bỏ phần nội dung chưa lưu?'))return;discardChanges();$('#rAdminEditor').innerHTML='<p class="sm">Chọn nội dung để sửa hoặc tạo mới.</p>';renderAdminList();}
    if(action==='add-row'){appendRow();state.dirty=true;recipePreview();}
    if(action==='remove-row'){b.closest('.res-component').remove();state.dirty=true;recipePreview();}
    if(action==='delete'&&state.editId&&confirm('Xóa nội dung này khỏi danh sách?')){
      b.disabled=true;try{await saveItems(state.adminData.items.filter(i=>i.id!==state.editId));state.editId=null;renderAdminContent();bridge.toast('Đã xóa nội dung.');}catch(e){editorMessage(e.message,true);b.disabled=false;}
    }
  });
  return {show,renderAdmin,discardChanges,isDirty:()=>state.dirty,catalogChanged:()=>{if(state.templates&&!$('#templatesView').hidden)renderTemplates();}};
}};
