// Runs only inside browser-check's isolated temporary database.
export async function checkRecipePricing({call,evaluate,wait,click,textClick,input,screenshot,base,assert}){
 await call('Emulation.setDeviceMetricsOverride',{width:1440,height:1050,deviceScaleFactor:1,mobile:false});
 await call('Page.navigate',{url:base+'/quan-tri'});await wait("!!document.querySelector('.admin-overview')");
 await evaluate(`(async()=>{
  const d=await(await fetch('/api/admin/catalog')).json();let revision=d.settings.revision;
  async function save(kind,value){const r=await fetch('/api/admin/catalog',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,kind,value})});if(!r.ok)throw new Error(await r.text());revision++;}
  await save('settings',{...d.settings,markup:0,round:0,laborPerBranch:0,laborPackage:0});
  for(const [id,name,f,price]of [['bundle_flower_a','Lan gốc A','lan',200000],['bundle_flower_b','Lan cùng giá B','lan',200000],['bundle_pot','Chậu mẫu gốc','chau',500000],['bundle_pot_up','Chậu nâng cấp','chau',800000]]){
   await save('product',{id,name,f,price,unit:f==='lan'?'cành':'cái',active:true,img:'',description:'',color:'',size:''});
  }
  await save('recipe',{id:'bundle_browser',name:'Mẫu giá trọn kiểm tra',subtitle:'Dữ liệu kiểm tra tạm',occasion:'',space:'',colors:'',image:'/images/white.webp',published:true,featured:true,laborMode:'canh',salePrice:2000000,customization:{allowedGroups:['lan','chau'],minBranches:10,maxBranches:12,minPrice:1000000},items:[{productId:'bundle_flower_a',quantity:10},{productId:'bundle_pot',quantity:1}]});
 })()`);
 await call('Page.navigate',{url:base+'/quan-tri'});await wait("!!document.querySelector('.admin-overview')");await click('[data-admin-tab="recipe"]');await input('[aria-label="Tìm trong quản trị"]','Mẫu giá trọn kiểm tra');await wait("document.querySelectorAll('.admin-list button').length===1");
 assert.equal(await evaluate("document.querySelectorAll('.admin-list .admin-recipe-thumb img').length"),1);
 await click('.admin-list button');await wait("!!document.querySelector('.admin-recipe-preview img')&&document.querySelector('.admin-recipe-preview img').naturalWidth>0");
 assert.equal(await evaluate("getComputedStyle(document.querySelector('.admin-recipe-preview img')).objectFit"),'contain');
 assert.equal(await evaluate("document.querySelector('[name=salePrice]').value"),'2000000');
 assert.ok(await evaluate("document.querySelector('.recipe-price-comparison').textContent.includes('2.500.000')"));
 await input('[name=image]','/images/pink.webp');await wait("document.querySelector('.admin-recipe-preview img').getAttribute('src')==='/images/pink.webp'&&document.querySelector('.admin-recipe-preview img').naturalWidth>0");
 await screenshot('admin-recipe-photo-price.png');
 await input('[name=image]','/images/recipe-missing-test.webp');await wait("document.querySelector('.admin-recipe-preview').textContent.includes('Không tải được ảnh mẫu')");
 await input('[name=image]','/images/pink.webp');await wait("!!document.querySelector('.admin-recipe-preview img')&&document.querySelector('.admin-recipe-preview img').naturalWidth>0");
 await evaluate("document.querySelector('form.admin-panel').requestSubmit()");await wait("!!document.querySelector('.editor-notice .admin-message')");
 await call('Page.navigate',{url:base+'/#mau-chau'});await wait("!!document.querySelector('[aria-label=\"Tìm mẫu\"]')");await input('[aria-label="Tìm mẫu"]','Mẫu giá trọn kiểm tra');await wait("document.querySelectorAll('.catalog-grid .product-card').length===1");await click('.catalog-grid .title-button');await wait("!!document.querySelector('.product-modal')");await textClick('Chọn mẫu và tùy chỉnh','.product-modal');
 await wait("document.querySelector('.summary-total strong').textContent==='2.000.000 ₫'");
 assert.ok(await evaluate("document.querySelector('[data-recipe-pricing]').textContent.includes('Giá mẫu')"));
 await click('.builder-tabs [data-group="lan"]');await input('[aria-label="Tìm thành phần"]','Lan cùng giá B');await wait("document.querySelectorAll('.option-grid .option-card').length===1");await click('[aria-label="Thêm Lan cùng giá B"]');await input('[aria-label="Số lượng Lan cùng giá B"]','10');await click('[aria-label="Bỏ Lan gốc A"]');
 await wait("!document.querySelector('.summary [role=alert]')&&document.querySelector('.summary-total strong').textContent==='2.000.000 ₫'");
 await screenshot('bundle-same-price-swap.png');
 await click('.builder-tabs [data-group="go"]');assert.ok(await evaluate("!!document.querySelector('.recipe-locked-note')"));
 assert.ok(await evaluate("[...document.querySelectorAll('.photo-product-action button')].every(b=>b.disabled)"));
 await click('.builder-tabs [data-group="chau"]');await input('[aria-label="Tìm thành phần"]','Chậu nâng cấp');await wait("document.querySelectorAll('.option-grid .option-card').length===1");await click('[aria-label="Chọn Chậu nâng cấp"]');
 await wait("document.querySelector('.summary-total strong').textContent==='2.300.000 ₫'");
 assert.ok(await evaluate("document.querySelector('[data-recipe-pricing]').textContent.includes('+300.000')"));await screenshot('bundle-price-adjustment.png');
 await textClick('Gửi yêu cầu đặt chậu','.summary');await wait("!!document.querySelector('.checkout-form')");
 await input('[name=name]','Khách mẫu kiểm tra');await input('[name=phone]','0901234567');await input('[name=recipient]','Người nhận');await input('[name=date]',new Date(Date.now()+86400000).toISOString().slice(0,10));await input('[name=address]','Địa chỉ kiểm tra');await click('.consent input');await screenshot('bundle-checkout.png');
 await evaluate("document.querySelector('.checkout-form').requestSubmit()");await wait("location.pathname.startsWith('/yeu-cau/')&&!!document.querySelector('[data-recipe-pricing]')");
 assert.equal(await evaluate("document.querySelector('.tracking-box>strong').textContent"),'2.300.000 ₫');await screenshot('bundle-order-tracking.png');
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await call('Page.navigate',{url:base+'/quan-tri'});await wait("!!document.querySelector('.admin-overview')");await click('[data-admin-tab="recipe"]');await input('[aria-label="Tìm trong quản trị"]','Mẫu giá trọn kiểm tra');await wait("document.querySelectorAll('.admin-list button').length===1");await click('.admin-list button');await wait("!!document.querySelector('.admin-recipe-preview img')");
 assert.ok(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),'Recipe admin mobile overflow');await screenshot('admin-recipe-mobile.png');
 return {adminRecipePhotos:'PASS',liveRecipePhotoPreview:'PASS',brokenRecipePhotoFallback:'PASS',bundleEqualPriceSwap:'PASS',bundleUpgradeDelta:'PASS',bundleCustomizationLocks:'PASS',bundleCheckoutAndSnapshot:'PASS',recipeAdminMobile:'PASS'};
}
