export async function checkDirectTemplateSave({click,textClick,evaluate,input,wait,screenshot,save,assert}){
 await click('[data-admin-tab="recipe"]');await wait("!!document.querySelector('.admin-list button')");
 await evaluate("[...document.querySelectorAll('.admin-list button')].find(b=>b.textContent.includes('Hồ điệp mini')).click()");
 await wait("!!document.querySelector('[aria-label=\"Thành phần 2\"]')");assert.equal(await evaluate("!!document.querySelector('[name=reviewed],[name=priceConfirmed],[name=laborConfirmed]')"),false);
 await save();await click('[aria-label="Xóa thành phần 2"]');await save();await wait("!!document.querySelector('.catalog-readiness.incomplete')");assert.equal(await evaluate("(async()=>{const id=document.querySelector('[name=id]').value;const d=await(await fetch('/api/catalog')).json();return d.recipes.some(r=>r.id===id);})()"),false);
 const notice=await evaluate("(()=>{const r=document.querySelector('.editor-notice').getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:innerHeight}})()");assert.ok(notice.top>=0&&notice.bottom<=notice.height,'Draft save notice must be visible in editor');await screenshot('admin-template-error-visible.png');
 await textClick('Thêm thành phần','form.admin-panel');await input('[aria-label="Thành phần 2"]','s6');await save();await screenshot('admin-template-direct-save.png');
}
export async function checkCompletion({click,textClick,evaluate,input,wait,screenshot,assert}){
 assert.equal(await evaluate("document.querySelector('[name=\"customer.email\"]').value"),'khach@example.test');
 assert.equal(await evaluate("document.querySelector('[name=\"customer.secondaryPhone\"]').value"),'0912345678');
 assert.equal(await evaluate("document.querySelector('[name=\"customer.paymentMethod\"]').value"),'bank_transfer');
 await input('[name=confirmedTotal]','770000');await input('[name=deliveryFee]','0');await input('[name=confirmation_note]','Khách đồng ý qua điện thoại');await input('[name=paymentStatus]','paid');await input('[name=paymentNote]','Đã nhận đủ, cập nhật thủ công');
 await textClick('Chốt đơn','.order-workflow');await wait("document.querySelector('.order-workflow-heading strong').textContent==='Đã chốt'");
 await textClick('Xác nhận hoàn tất đơn','.order-workflow');await click('[data-complete-order]');await wait("!!document.querySelector('.order-finished')");
 assert.equal(await evaluate("document.querySelectorAll('.admin-list button').length"),0);assert.ok(await evaluate("document.querySelector('.order-finished').textContent.includes('Hoàn tất:')"));await screenshot('admin-order-completed.png');
 await click('[data-order-scope="completed"]');await wait("document.querySelectorAll('.admin-list button').length===1");
}
export async function checkAuditAndDelete({call,click,textClick,evaluate,input,wait,screenshot,save,assert}){
 await click('[data-admin-group="go"]');await textClick('Thêm mới','.commerce-toolbar');await input('[name=name]','Lũa kiểm tra xóa');await input('[name=price]','123000');await save();
 const id=await evaluate("document.querySelector('[name=id]').value");
 await evaluate("setTimeout(()=>document.querySelector('.delete-record-button').click(),30)");let accepted=false;
 for(let i=0;i<20;i++){try{await call('Page.handleJavaScriptDialog',{accept:true});accepted=true;break;}catch{await new Promise(r=>setTimeout(r,50));}}assert.equal(accepted,true);
 await wait("!!document.querySelector('.admin-message')&&document.querySelector('.admin-message').textContent.includes('Đã xóa')");
 assert.equal(await evaluate(`(async()=>{const d=await(await fetch('/api/admin/catalog')).json();return d.products.some(p=>p.id===${JSON.stringify(id)})})()`),false);
 await click('[data-admin-tab="history"]');await wait("!!document.querySelector('.history-entry')");await input('[aria-label="Nhóm lịch sử"]','product');await input('[aria-label="Thao tác lịch sử"]','delete');await wait("document.querySelector('.history-count').textContent.startsWith('1 bản ghi')");await click('.history-entry summary');assert.ok(await evaluate("document.querySelector('.history-detail').textContent.includes('123.000')"));await screenshot('admin-history-deletion.png');
 await input('[aria-label="Thao tác lịch sử"]','update');await input('[aria-label="Tìm lịch sử"]','s1');await wait("document.querySelector('.history-count').textContent.startsWith('1 bản ghi')");await click('.history-entry summary');assert.ok(await evaluate("document.querySelector('.history-detail').textContent.includes('Giá vốn')"));assert.ok(await evaluate("document.querySelector('.history-detail').textContent.includes('200.000')&&document.querySelector('.history-detail').textContent.includes('120.000')"));await screenshot('admin-history-price-name.png');
}
