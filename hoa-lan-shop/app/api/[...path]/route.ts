import {NextRequest,NextResponse} from 'next/server';
import * as shop from '@/lib/shop';
import {storeCustomerImage,readCustomerImage,cleanupUnsentImages} from '@/lib/customer-media';
import {storeCatalogImage,readCatalogImage} from '@/lib/catalog-media';
import {importCatalogImages} from '@/lib/catalog-import';
import {scheduleMediaMaintenance} from '@/lib/media-maintenance';
import {mediaLimits} from '@/lib/media-policy';
import {database} from '@/lib/db';
import {limitedBody} from '@/lib/request-body';
export const runtime='nodejs';export const dynamic='force-dynamic';
const attempts=new Map<string,{count:number;until:number}>();
function rate(key:string,max:number,windowMs:number){const now=Date.now();let r=attempts.get(key);if(!r||r.until<now){r={count:0,until:now+windowMs};attempts.set(key,r);}if(++r.count>max)throw new shop.ShopError('Bạn thao tác hơi nhanh. Vui lòng thử lại sau.',429);if(attempts.size>10000)for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);}
async function handle(req:NextRequest){try{scheduleMediaMaintenance();
 const route=req.nextUrl.pathname.slice(5),method=req.method,token=req.cookies.get('hl_shop_session')?.value;
 const origin=req.headers.get('origin'),host=req.headers.get('host');if(origin&&new URL(origin).host!==host)throw new shop.ShopError('Nguồn yêu cầu không hợp lệ.',403);
 const ip=req.headers.get('x-real-ip')||'local';
 if(route==='catalog-media'&&method==='POST'){
  if(!await shop.authenticated(token))throw new shop.ShopError('Hãy đăng nhập quản trị.',401);rate('catalog-media:'+ip,120,60000);
  const contentType=req.headers.get('content-type')||'';if(!contentType.startsWith('multipart/form-data'))throw new shop.ShopError('Cần chọn một ảnh.',415);const bytes=await limitedBody(req,450000);let form:FormData;try{form=await new Response(bytes,{headers:{'Content-Type':contentType}}).formData();}catch{throw new shop.ShopError('Dữ liệu ảnh không hợp lệ.');}const file=form.get('image');if(!(file instanceof File))throw new shop.ShopError('Hãy chọn ảnh.');return NextResponse.json(await storeCatalogImage(new Uint8Array(await file.arrayBuffer())),{status:201,headers:{'Cache-Control':'no-store'}});
 }
 if(route.startsWith('catalog-media/')&&['GET','HEAD'].includes(method)){const photo=await readCatalogImage(route.slice('catalog-media/'.length));return new NextResponse(method==='HEAD'?null:new Uint8Array(photo.bytes),{headers:{'Content-Type':photo.contentType,'Content-Length':String(photo.bytes.length),'Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'}});}
 if(route==='customer-media'&&method==='POST'){
  rate('media:'+ip,20,60000);const contentType=req.headers.get('content-type')||'';if(!contentType.startsWith('multipart/form-data'))throw new shop.ShopError('Cần chọn một ảnh.',415);
  const bytes=await limitedBody(req,900000);let form:FormData;try{form=await new Response(bytes,{headers:{'Content-Type':contentType}}).formData();}catch{throw new shop.ShopError('Dữ liệu ảnh không hợp lệ.');}const file=form.get('image');if(!(file instanceof File))throw new shop.ShopError('Hãy chọn ảnh để gửi.');
  await cleanupUnsentImages().catch(()=>{});const stored=await storeCustomerImage(new Uint8Array(await file.arrayBuffer()));return NextResponse.json(stored,{status:201,headers:{'Cache-Control':'no-store'}});
 }
 if(route.startsWith('customer-media/')&&method==='GET'){const photo=await readCustomerImage(route.slice('customer-media/'.length));return new NextResponse(new Uint8Array(photo.bytes),{headers:{'Content-Type':photo.contentType,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'}});}
 let input:Record<string,any>={};if(!['GET','HEAD'].includes(method)){if(!req.headers.get('content-type')?.startsWith('application/json'))throw new shop.ShopError('Cần dữ liệu JSON.',415);const raw=new TextDecoder().decode(await limitedBody(req,150000));try{input=JSON.parse(raw);}catch{throw new shop.ShopError('Dữ liệu chưa hợp lệ.');}if(!input||Array.isArray(input)||typeof input!=='object')throw new shop.ShopError('Dữ liệu chưa hợp lệ.');}
 const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'no-store'}});
 if(route==='catalog'&&method==='GET')return json(await shop.publicCatalog());
 if(route==='event/voucher'&&method==='GET')return json(await shop.publicVoucherEvent(req.nextUrl.searchParams.get('type')||req.nextUrl.searchParams.get('v')||''));
 if(route==='event/voucher/register'&&method==='POST'){rate('voucher-reg:'+ip,15,60000);return json(await shop.createVoucherRegistration(input),201);}
 if(route==='quotes'&&method==='POST'){rate('quote:'+ip,120,60000);return json(await shop.createQuote(input as any));}
 if(route==='consultations'&&method==='POST'){rate('order:'+ip,15,60000);return json(await shop.createConsultation(input),201);}
 if(route==='wholesale-orders'&&method==='POST'){rate('order:'+ip,15,60000);return json(await shop.createWholesaleOrder(input),201);}
 if(route==='orders'&&method==='POST'){rate('order:'+ip,15,60000);return json(await shop.createOrder(input),201);}
 if(route.startsWith('requests/')&&method==='GET'){const value=await shop.publicOrder(route.slice(9));if(!value)throw new shop.ShopError('Không tìm thấy yêu cầu.',404);return json(value);}
 if(route==='admin/session'&&method==='GET')return json({authenticated:await shop.authenticated(token)});
 if(route==='admin/login'&&method==='POST'){rate('login:'+ip,10,60000);const session=await shop.login(input.password);const res=json({ok:true});res.cookies.set('hl_shop_session',session,{httpOnly:true,sameSite:'strict',secure:req.nextUrl.protocol==='https:'||req.headers.get('x-forwarded-proto')==='https',path:'/',maxAge:43200});return res;}
 if(!route.startsWith('admin/'))throw new shop.ShopError('Không tìm thấy đường dẫn.',404);
 if(!await shop.authenticated(token))throw new shop.ShopError('Hãy đăng nhập quản trị.',401);
 if(route==='admin/logout'&&method==='POST'){await shop.logout(token!);const res=json({ok:true});res.cookies.delete('hl_shop_session');return res;}
 if(route==='admin/internal/guides'&&method==='GET')return json(await shop.internalGuides());
 if(route==='admin/internal/guides'&&['PUT','DELETE'].includes(method))return json(await shop.saveInternalGuide(input,method==='DELETE'));
 if(route==='admin/internal/quotes'&&method==='GET')return json(await shop.internalQuotes(Object.fromEntries(req.nextUrl.searchParams)));
 if(route.startsWith('admin/internal/quotes/')&&method==='DELETE')return json(await shop.deleteInternalQuote(route.slice('admin/internal/quotes/'.length)));
 if(route==='admin/media-usage'&&method==='GET'){const usage=(await(await database()).query('SELECT (SELECT COALESCE(sum(byte_size),0) FROM catalog_media)::text AS catalog,(SELECT COALESCE(sum(byte_size),0) FROM customer_media)::text AS customer')).rows[0];return json({catalog:Number(usage.catalog),customer:Number(usage.customer),limits:mediaLimits()});}
 if(route==='admin/catalog/import'&&method==='POST'){rate('catalog-import:'+ip,120,60000);return json(await importCatalogImages(input),201);}
 if(route==='admin/catalog'&&method==='GET')return json(await shop.adminCatalog());
 if(route==='admin/catalog'&&method==='PUT')return json(await shop.saveCatalog(input));
 if(route==='admin/catalog'&&method==='DELETE')return json(await shop.deleteCatalog(input));
 if(route==='admin/history'&&method==='GET')return json(await shop.auditHistory(Object.fromEntries(req.nextUrl.searchParams)));
 if(route==='admin/orders'&&method==='GET')return json(req.nextUrl.searchParams.has('page')?await shop.adminOrders(Object.fromEntries(req.nextUrl.searchParams)):await shop.adminOrders());
 if(route.startsWith('admin/orders/')&&method==='GET')return json(await shop.adminOrder(route.slice(13)));
 if(route.startsWith('admin/orders/')&&method==='PUT')return json(await shop.updateOrder(route.slice(13),input));
 if(route==='admin/vouchers'&&method==='GET')return json(await shop.adminVoucherOverview(Object.fromEntries(req.nextUrl.searchParams)));
 if(route==='admin/vouchers/event-config'&&method==='PUT')return json(await shop.saveVoucherEventConfig(input));
 if(route==='admin/vouchers/types'&&method==='PUT')return json(await shop.saveVoucherType(input));
 if(route.startsWith('admin/vouchers/types/')&&method==='DELETE')return json(await shop.deleteVoucherType(decodeURIComponent(route.slice('admin/vouchers/types/'.length))));
 if(route==='admin/vouchers/issue'&&method==='POST')return json(await shop.issueVoucher(input),201);
 if(route.startsWith('admin/vouchers/registrations/')&&route.endsWith('/reject')&&method==='POST')return json(await shop.rejectVoucherRegistration(route.slice('admin/vouchers/registrations/'.length,-'/reject'.length),input));
 if(route.startsWith('admin/vouchers/issued/')&&method==='PUT')return json(await shop.updateIssuedVoucher(route.slice('admin/vouchers/issued/'.length),input));
 if(route==='admin/password'&&method==='PUT'){await shop.changePassword(input.currentPassword,input.newPassword,token!);return json({ok:true});}
 throw new shop.ShopError('Không tìm thấy đường dẫn.',404);
 }catch(e){if(e instanceof shop.ShopError)return NextResponse.json({error:e.message},{status:e.status});console.error('Shop API:',e);return NextResponse.json({error:'Chưa thực hiện được yêu cầu. Vui lòng thử lại sau.'},{status:500});}}
export const GET=handle,HEAD=handle,POST=handle,PUT=handle,DELETE=handle;
