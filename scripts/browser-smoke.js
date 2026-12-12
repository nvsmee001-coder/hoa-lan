// Kiểm tra giao diện bằng Chrome headless, dùng JSON tạm, không đụng data thật.
'use strict';
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const assert=require('node:assert/strict');
const {createApp}=require('../server');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function main(){
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'lan-browser-'));
  const dataDir=path.join(temp,'data'),profile=path.join(temp,'chrome');
  const shared=process.env.SHARED_DATABASE_SMOKE==='1';
  if(shared){const catalog=structuredClone(require('../catalog.seed.json'));catalog.sharedDatabase=true;catalog.products.forEach(p=>{if(p.f==='lan')p.unit='cành';if(p.f==='tt')p.active=false;});catalog.products[0].price=100000;catalog.products.push({id:'base-test',f:'base',name:'Đế thử',unit:'cái',price:50000,img:'',active:true},{id:'decor-test',f:'decor',name:'Trúc thử',unit:'cây',price:40000,img:'',active:true});catalog.baseRules=[{potId:'s6',baseId:'base-test',pricing:'included'}];await fs.mkdir(dataDir);await fs.writeFile(path.join(dataDir,'catalog.json'),JSON.stringify(catalog));}
  const server=await createApp({dataDir});server.listen(0,'127.0.0.1');await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  const executable=process.env.CHROME_PATH||(process.platform==='win32'?'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe':'google-chrome');
  const browser=spawn(executable,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
  let socket;const errors=[];
  try{
    let stderr='';browser.stderr.on('data',chunk=>{stderr+=chunk;});let launchError;browser.on('error',error=>{launchError=error;});
    let endpoint;
    for(let i=0;i<100;i++){if(launchError)throw launchError;endpoint=stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];if(endpoint)break;await delay(100);}
    if(!endpoint)throw new Error('Chrome không khởi động được: '+stderr.slice(-1000));
    const debugBase=endpoint.replace(/^ws:/,'http:').split('/devtools/')[0];
    const target=await (await fetch(debugBase+'/json/new?'+encodeURIComponent(base),{method:'PUT'})).json();
    socket=new WebSocket(target.webSocketDebuggerUrl);await once(socket,'open');
    let counter=0;const waiting=new Map();
    socket.addEventListener('message',event=>{const value=JSON.parse(event.data);if(value.id){const request=waiting.get(value.id);if(request){waiting.delete(value.id);value.error?request.reject(new Error(value.error.message)):request.resolve(value.result);}}else if(value.method==='Runtime.exceptionThrown')errors.push(value.params.exceptionDetails);});
    function call(method,params={}){const id=++counter;return new Promise((resolve,reject)=>{waiting.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});}
    async function evaluate(expression){const result=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw new Error(JSON.stringify(result.exceptionDetails));return result.result.value;}
    async function wait(expression){for(let i=0;i<120;i++){if(await evaluate(expression))return;await delay(100);}throw new Error('Chờ quá lâu: '+expression);}
    async function click(selector){return evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);}
    async function input(selector,value){return evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('input',{bubbles:true}));})()`);}
    async function submit(selector){return evaluate(`document.querySelector(${JSON.stringify(selector)}).requestSubmit()`);}
    async function reload(){await evaluate('window.__qaBeforeReload=true');await call('Page.reload',{ignoreCache:true});await wait("!window.__qaBeforeReload && document.querySelector('#appNav') && !document.querySelector('#appNav').hidden");}
    await call('Runtime.enable');await call('Page.enable');
    await wait("document.querySelector('#appNav') && !document.querySelector('#appNav').hidden");
    assert.equal(await evaluate("!!document.querySelector('script[src=\"resources.js\"]')"),false,'Nội dung không tải cùng bộ tính ban đầu');
    await call('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
    if(shared){
      await click('[data-pick="lan"]');await click('[data-add="s1"]');await click('[data-add="s1"]');await click('#mDone');
      await click('[data-pick="chau"]');await click('[data-add="s6"]');await click('#mDone');
      assert.equal(await evaluate("document.querySelectorAll('#lines-base .ln').length"),1);assert.equal(await evaluate("document.querySelector('#lines-base input').disabled"),true);assert.equal(await evaluate("document.querySelector('#mSell').textContent"),'670.000 đ');
      await click('[data-pick="decor"]');await click('[data-add="decor-test"]');await click('#mDone');assert.equal(await evaluate("document.querySelector('#mSell').textContent"),'720.000 đ');
      await click('[data-pick="chau"]');await click('[data-add="s7"]');await click('#mDone');assert.equal(await evaluate("document.querySelectorAll('#lines-chau .ln').length"),1);assert.equal(await evaluate("document.querySelectorAll('#lines-base .ln').length"),0);assert.equal(await evaluate("document.querySelector('#mSell').textContent"),'980.000 đ');
      await click('[data-pick="chau"]');await click('[data-add="s6"]');await click('#mDone');await click('#save');await wait("document.querySelectorAll('.hi').length===1");assert.equal(await evaluate("document.querySelector('.hi .sell').textContent"),'720.000');assert.deepEqual(errors,[]);
      console.log(JSON.stringify({sharedCatalogUi:'PASS',automaticBase:'PASS',singlePot:'PASS',switchPotRemovesBase:'PASS',decorAndBranchPricing:'PASS',savedAmountMatchesPreview:'PASS'}));await call('Browser.close').catch(()=>{});return;
    }
    await click('[data-pick="lan"]');await click('[data-add="s1"]');await click('[data-add="s1"]');await click('#mDone');
    assert.equal(await evaluate("document.querySelector('#mSell').textContent"),'600.000 đ');
    await click('#save');await wait("document.querySelectorAll('.hi').length===1");
    await click('[data-view="admin"]');await input('#loginPassword','1111');await submit('#loginForm');await wait("!!document.querySelector('#settingsForm')");
    await click('[data-edit="s1"]');await input('#editPrice','230.000');await input('#editDescription','Hoa trắng, 2 cành. Mô tả thử nghiệm.');await input('#editImage',base+'/missing.png');await submit('#productForm');
    await wait("document.querySelector('#sync').textContent.includes('phiên bản 2')");
    await input('#settingLabor','40.000');await input('#settingMarkup','50');await input('#settingRound','5.000');await input('#settingName','Vườn lan thử nghiệm');await submit('#settingsForm');
    await wait("document.querySelector('#settingsMessage').textContent.includes('Đã lưu')");
    assert.equal(await evaluate("document.querySelector('#shopTitle').textContent"),'Vườn lan thử nghiệm');
    await input('#oldPassword','1111');await input('#newPassword','2222');await input('#repeatPassword','2222');await submit('#passwordForm');
    await wait("document.querySelector('#passwordMessage').textContent.includes('Đã đổi')");
    await click('#logout');await wait("!!document.querySelector('#loginForm')");await input('#loginPassword','2222');await submit('#loginForm');await wait("!!document.querySelector('#settingsForm')");
    await click('[data-view="calc"]');assert.equal(await evaluate("document.querySelector('#mSell').textContent"),'810.000 đ');
    assert.equal(await evaluate("document.querySelector('.hi .sell').textContent"),'600.000');
    await input('[data-qty]','1,5');assert.equal(await evaluate("document.querySelector('[data-qty]').getAttribute('aria-invalid')"),'true');await input('[data-qty]','2');
    await click('#save');await wait("document.querySelectorAll('.hi').length===2");
    await fs.mkdir(path.join(__dirname,'..','artifacts'),{recursive:true});
    async function screenshot(name){const shot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await fs.writeFile(path.join(__dirname,'..','artifacts',name),Buffer.from(shot.data,'base64'));}
    await screenshot('desktop.png');
    await click('[data-view="products"]');await input('#productSearch','ho diep trang');
    assert.equal(await evaluate("document.querySelectorAll('#productGrid .tile').length"),1);
    await wait("!!document.querySelector('#productGrid .image-fallback')");
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await screenshot('mobile-products.png');
    for(const view of ['calc','products','templates','guides','admin']){
      await click('[data-view="'+view+'"]');
      if(view==='templates')await wait("!!document.querySelector('#rTemplateList')");
      if(view==='guides')await wait("!!document.querySelector('#rGuideList')");
      const width=await evaluate('({scroll:document.documentElement.scrollWidth,width:innerWidth})');assert.ok(width.scroll<=width.width+1,'Tràn ngang trên mobile: '+view+' '+JSON.stringify(width));
    }
    await click('[data-view="calc"]');await screenshot('mobile-calculator.png');
    // Chạy thật luồng Excel và đọc lại file; không chỉ kiểm tra giá trị trên màn hình.
    await evaluate(`window.__excelBlob=null;URL.createObjectURL=blob=>{window.__excelBlob=blob;return 'blob:qa';};HTMLAnchorElement.prototype.click=function(){};document.querySelector('#xall').click();`);
    await wait("window.__excelBlob && document.querySelector('#tmsg').textContent.startsWith('Đã xuất')");
    const workbook=await evaluate(`(async()=>{const wb=new ExcelJS.Workbook();await wb.xlsx.load(await window.__excelBlob.arrayBuffer());return wb.worksheets.map(ws=>({name:ws.name,rows:ws.rowCount}));})()`);
    assert.equal(workbook.length,3);assert.equal(workbook[0].name,'Tổng hợp');
    // Hai tab mới chỉ đọc; áp dụng mẫu là hành động riêng của sale.
    await input('#cus','Khách mẫu QA');await input('#nt','Giữ ghi chú khách');
    await click('[data-view="guides"]');await wait("!!document.querySelector('#rGuideList')");
    assert.equal(await evaluate("document.querySelectorAll('#rGuideList .res-card').length"),12);
    await input('#rGuideSearch','tuoi theo do am');assert.equal(await evaluate("document.querySelectorAll('#rGuideList .res-card').length"),1);
    await click('[data-r-action="guide"][data-r-id="g-tuoi"]');assert.ok(await evaluate("document.querySelector('#guidesView .res-prose').textContent.includes('Kiểm tra giá thể')"));
    assert.equal(await evaluate("document.querySelector('#mSell').textContent"),'810.000 đ');
    await call('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await screenshot('desktop-guides.png');
    await click('[data-view="templates"]');await wait("!!document.querySelector('#rTemplateList')");assert.equal(await evaluate("document.querySelectorAll('#rTemplateList .res-card').length"),5);
    await click('[data-r-action="template"][data-r-id="m-trang3"]');assert.equal(await evaluate("document.querySelectorAll('#rTemplateParts input').length"),6);
    assert.ok(await evaluate("document.querySelector('#rTemplateTotal').textContent.includes('1.720.000')"));
    await click('[data-r-option="s11"]');assert.ok(await evaluate("document.querySelector('#rTemplateTotal').textContent.includes('1.690.000')"));
    assert.equal(await evaluate("document.querySelector('#mSell').textContent"),'810.000 đ');
    await evaluate('window.confirm=()=>true');await click('#rApplyTemplate');
    assert.equal(await evaluate("document.querySelector('#mSell').textContent"),'1.690.000 đ');assert.equal(await evaluate("document.querySelector('#cus').value"),'Khách mẫu QA');assert.equal(await evaluate("document.querySelector('#nt').value"),'Giữ ghi chú khách');
    const revisionBefore=await evaluate("fetch('/api/catalog').then(r=>r.json()).then(c=>c.revision)");
    await click('[data-view="admin"]');await click('[data-r-action="admin-kind"][data-r-kind="guides"]');await wait("!!document.querySelector('#rAdminList')");
    await click('[data-r-action="edit"][data-r-id="g-tuoi"]');await input('#rEditTitle','Tưới hồ điệp — bản vựa duyệt');await input('#rEditBody','Nội dung do admin sửa.\n<script>window.__unsafe=true</script>');await submit('#rGuideForm');
    await wait("document.querySelector('#rEditorMessage').textContent.includes('Đã lưu')");
    // Bản nháp không xuất hiện cho sale; xuất bản/ẩn/xóa không sửa giá.
    await click('[data-r-action="new"]');await input('#rEditTitle','Nội dung chưa công bố');await input('#rEditBody','Nội dung nháp dùng để kiểm tra.');await submit('#rGuideForm');await wait("document.querySelector('#rEditorMessage').textContent.includes('Đã lưu')");
    assert.equal(await evaluate("fetch('/api/guides').then(r=>r.json()).then(d=>d.items.some(i=>i.title==='Nội dung chưa công bố'))"),false);
    await input('#rEditStatus','published');await submit('#rGuideForm');await wait("document.querySelector('#rEditorMessage').textContent.includes('Đã lưu')");
    assert.equal(await evaluate("fetch('/api/guides').then(r=>r.json()).then(d=>d.items.some(i=>i.title==='Nội dung chưa công bố'))"),true);
    await click('[data-r-action="delete"]');await wait("!document.querySelector('#rGuideForm')");
    await click('[data-r-action="admin-kind"][data-r-kind="templates"]');await wait("!!document.querySelector('[data-r-action=edit][data-r-id=\"m-trang3\"]')");
    await click('[data-r-action="edit"][data-r-id="m-trang3"]');await input('#rEditSteps','Bước chuẩn bị đã được admin chỉnh.');await input('#rEditNotes','Kiểm tra định mức của vựa.');await click('#rEditVerified');await submit('#rTemplateForm');
    await wait("document.querySelector('#rEditorMessage').textContent.includes('Đã lưu')");
    assert.equal(await evaluate("fetch('/api/catalog').then(r=>r.json()).then(c=>c.revision)"),revisionBefore);assert.equal(await evaluate("document.querySelector('#mSell').textContent"),'1.690.000 đ');
    await click('[data-view="guides"]');await wait("!!document.querySelector('#guidesView .res-prose')");
    assert.ok(await evaluate("document.querySelector('#guidesView .res-prose').textContent.includes('<script>window.__unsafe=true</script>')"));assert.equal(await evaluate('window.__unsafe===true'),false);
    await click('[data-view="templates"]');await wait("!!document.querySelector('#rTemplateParts')");assert.ok(await evaluate("document.querySelector('#templatesView .res-prose').textContent.includes('admin chỉnh')"));
    await screenshot('desktop-template.png');
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    for(const view of ['guides','templates','admin']){await click('[data-view="'+view+'"]');if(view==='guides')await wait("!!document.querySelector('#guidesView .res-prose')");if(view==='templates')await wait("!!document.querySelector('#rTemplateParts')");const w=await evaluate('({scroll:document.documentElement.scrollWidth,width:innerWidth})');assert.ok(w.scroll<=w.width+1,view+' tràn ngang');}
    await click('[data-view="templates"]');await wait("!!document.querySelector('#rTemplateParts')");await screenshot('mobile-template.png');
    // Lỗi API nội dung không chặn việc chuyển về bộ tính.
    await call('Network.enable');await call('Network.setBlockedURLs',{urls:['*/api/guides']});
    await click('[data-view="guides"]');await wait("!!document.querySelector('#guidesView .res-prose')");await click('[data-r-action="guides-back"]');await click('[data-r-action="reload"][data-r-kind="guides"]');await wait("!!document.querySelector('#guidesView .res-error')");
    await click('[data-view="calc"]');assert.equal(await evaluate("document.querySelector('#mSell').textContent"),'1.690.000 đ');
    // Lỗi tải cả module được giữ trong tab nội dung, không làm lỗi app.js.
    await call('Network.setBlockedURLs',{urls:['*resources.js*']});await reload();
    await click('[data-view="guides"]');await wait("!!document.querySelector('#guidesView .hint.error')");await click('[data-view="calc"]');assert.equal(await evaluate("document.querySelector('#mSell').textContent"),'1.690.000 đ');
    await call('Network.setBlockedURLs',{urls:[]});await click('[data-view="guides"]');await wait("!!document.querySelector('#rGuideList')");
    // Stylesheet lỗi phải được thử tải lại cùng hướng dẫn, không giữ link hỏng.
    await call('Network.setBlockedURLs',{urls:['*resources.css*']});await reload();
    await click('[data-view="guides"]');await wait("!!document.querySelector('#guidesView .hint.error')");
    await call('Network.setBlockedURLs',{urls:[]});await click('#guidesView button');await wait("!!document.querySelector('#rGuideList') && !!document.querySelector('#resourcesStyle')?.sheet");
    assert.deepEqual(errors,[],'Lỗi JavaScript trong trình duyệt');
    console.log(JSON.stringify({ui:'PASS',loginAndPassword:'PASS',sharedPriceAndHistory:'PASS',mobile:'PASS',brokenImageFallback:'PASS',contentAdminAndDrafts:'PASS',templateApplication:'PASS',contentIsolation:'PASS',excelSheets:workbook,screenshots:'artifacts/'},null,2));
    await call('Browser.close').catch(()=>{});
  }finally{
    socket?.close();if(browser.exitCode===null){browser.kill();await Promise.race([once(browser,'exit'),delay(3000)]);}
    const closing=once(server,'close');server.close();server.closeAllConnections();await closing;
    // Profile là thư mục tạm được tạo bởi chính script, kiểm tra biên trước khi dọn.
    if(path.dirname(temp)===os.tmpdir()&&path.basename(temp).startsWith('lan-browser-')){
      await fs.rm(temp,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(e=>console.warn('Không dọn được profile tạm:',e.message));
    }
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
