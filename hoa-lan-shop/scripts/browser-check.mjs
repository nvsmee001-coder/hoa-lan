import {runCommerceFlow} from './browser-commerce-flow.mjs';
import {checkRecipePricing} from './browser-recipe-flow.mjs';
import {checkUnifiedAdmin} from './browser-unified-flow.mjs';
import {checkLogicCorrections} from './browser-logic-flow.mjs';
import {checkCustomerJourney} from './browser-journey-flow.mjs';
import {checkProductSelling} from './browser-selling-flow.mjs';
import {checkCatalogDrafts} from './browser-drafts-flow.mjs';
import {checkAdminMedia} from './browser-admin-media-flow.mjs';
import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {spawn} from 'node:child_process';import {once} from 'node:events';import http from 'node:http';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');const delay=ms=>new Promise(r=>setTimeout(r,ms));
const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'shop-browser-'));const probe=http.createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(r=>probe.close(r));
const internalProbe=http.createServer();internalProbe.listen(0,'127.0.0.1');await once(internalProbe,'listening');const internalPort=internalProbe.address().port;await new Promise(r=>internalProbe.close(r));
const unified=process.env.UNIFIED_ADMIN_SMOKE==='1';
const server=spawn(process.execPath,unified?['--import','tsx','scripts/browser-unified-server.ts',String(port),String(internalPort)]:[path.join(root,'node_modules/next/dist/bin/next'),'start','--hostname','127.0.0.1','--port',String(port)],{cwd:root,env:{...process.env,DATABASE_URL:'',NODE_ENV:'production',ALLOW_LOCAL_DB:'1',DISABLE_MEDIA_MAINTENANCE:'1',SHOP_DB_DIR:path.join(tmp,'db'),SHOP_MEDIA_DIR:path.join(tmp,'media'),ADMIN_INITIAL_PASSWORD:'preview-1111',...(unified?{BROWSER_FIXTURE_SERVER:'1',BROWSER_FIXTURE_DIR:tmp,SHOP_ORIGIN:'http://127.0.0.1:'+port}:{})},windowsHide:true,stdio:['ignore','pipe','pipe']});let logs='';server.stdout.on('data',x=>logs+=x);server.stderr.on('data',x=>logs+=x);
let browser,socket;const errors=[];const base='http://127.0.0.1:'+port;
try{
 for(let i=0;i<100;i++){try{if((await fetch(base)).ok)break;}catch{}if(i===99)throw new Error(logs);await delay(200);}
 browser=spawn(process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+path.join(tmp,'chrome'),'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});let output='';browser.stderr.on('data',x=>output+=x);let endpoint;
 for(let i=0;i<100;i++){endpoint=output.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];if(endpoint)break;await delay(100);}if(!endpoint)throw new Error(output);
 const debug=endpoint.replace('ws:','http:').split('/devtools/')[0];const target=await(await fetch(debug+'/json/new?'+encodeURIComponent(base),{method:'PUT'})).json();socket=new WebSocket(target.webSocketDebuggerUrl);await once(socket,'open');let seq=0;const waiting=new Map();
 socket.addEventListener('message',e=>{const d=JSON.parse(e.data);if(d.id){const w=waiting.get(d.id);if(w){waiting.delete(d.id);d.error?w.reject(d.error):w.resolve(d.result);}}else if(d.method==='Runtime.exceptionThrown')errors.push(d.params.exceptionDetails);});
 function call(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;const timer=setTimeout(()=>{waiting.delete(id);reject(new Error('CDP timeout: '+method+' '+JSON.stringify(params).slice(0,250)));},20000);waiting.set(id,{resolve:r=>{clearTimeout(timer);resolve(r)},reject:e=>{clearTimeout(timer);reject(e)}});socket.send(JSON.stringify({id,method,params}));});}
 async function evaluate(expression){const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
 async function wait(expression){for(let i=0;i<150;i++){try{if(await evaluate(expression))return;}catch{}await delay(100);}throw new Error('Timeout: '+expression+'\n'+await evaluate('document.body.innerText.slice(-2500)'));}
 async function reveal(selector){const panel=await evaluate(`document.querySelector(${JSON.stringify(selector)})?.closest('[data-order-panel][hidden]')?.dataset.orderPanel||''`);if(panel){await evaluate(`document.querySelector('[data-order-tab="'+${JSON.stringify(panel)}+'"]').click()`);await wait(`!document.querySelector(${JSON.stringify(selector)}).closest('[data-order-panel]').hidden`);}}
 const click=async selector=>{if(selector.startsWith('.entry-actions'))await wait("Number(getComputedStyle(document.querySelector('.entry-content')).opacity)===1");await reveal(selector);return evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);};
 async function textClick(text,scope='body'){await reveal(scope);await evaluate(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(scope)}+' button')].find(b=>b.textContent.trim()===${JSON.stringify(text)});if(!b)throw new Error('Button missing: '+${JSON.stringify(text)});b.click()})()`);}
 async function input(selector,value){await reveal(selector);await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});const proto=el.tagName==='SELECT'?HTMLSelectElement.prototype:el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));})()`);}
 async function screenshot(name){await evaluate('window.scrollTo(0,0)');await delay(200);const r=await call('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(root,'artifacts',name),Buffer.from(r.data,'base64'));}
 await call('Runtime.enable');await call('Page.enable');await call('Emulation.setDeviceMetricsOverride',{width:1440,height:1050,deviceScaleFactor:1,mobile:false});await fs.mkdir(path.join(root,'artifacts'),{recursive:true});
 const outcomes=await runCommerceFlow({call,evaluate,wait,click,textClick,input,screenshot,base,assert});
 Object.assign(outcomes,await checkRecipePricing({call,evaluate,wait,click,textClick,input,screenshot,base,assert}));
 if(unified)Object.assign(outcomes,await checkUnifiedAdmin({call,evaluate,wait,click,textClick,input,screenshot,base,internalBase:'http://127.0.0.1:'+internalPort,assert}));
 Object.assign(outcomes,await checkLogicCorrections({call,evaluate,wait,click,textClick,input,screenshot,base,assert}));
 Object.assign(outcomes,await checkCustomerJourney({call,evaluate,wait,click,textClick,input,screenshot,base,assert}));
 Object.assign(outcomes,await checkAdminMedia({call,evaluate,wait,click,textClick,input,screenshot,base,internalBase:unified?'http://127.0.0.1:'+internalPort:null,assert}));
 Object.assign(outcomes,await checkCatalogDrafts({call,evaluate,wait,click,textClick,input,screenshot,base,internalBase:unified?'http://127.0.0.1:'+internalPort:null,assert}));
 Object.assign(outcomes,await checkProductSelling({call,evaluate,wait,click,textClick,input,screenshot,base,internalBase:unified?'http://127.0.0.1:'+internalPort:null,assert}));
 assert.deepEqual(errors,[]);console.log(JSON.stringify({...outcomes,screenshots:'artifacts/'},null,2));await call('Browser.close').catch(()=>{});
}finally{
 socket?.close();if(browser&&browser.exitCode===null)browser.kill();if(server.exitCode===null)server.kill();await delay(1200);
 if(path.dirname(tmp)===os.tmpdir()&&path.basename(tmp).startsWith('shop-browser-'))await fs.rm(tmp,{recursive:true,force:true,maxRetries:6,retryDelay:500}).catch(()=>{});
}
