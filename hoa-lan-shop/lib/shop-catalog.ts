import {randomBytes} from 'node:crypto';
import {database,type Connection} from './db';
import {ShopError,fail,clean,amount,decimal,imageUrl} from './errors';
import {ConfigurationError,configure,priceConfiguration} from './configuration';
import {productIssue,publicCatalogData,recipeIssues} from './catalog';
import {groups,decorKinds,paymentMethods,type Product,type Recipe,type Settings,type Guide,type Choice,type LaborMode,type PotBaseRule,type PublicQuote} from './types';
import {recordAudit} from './audit';
import {priceRecipe} from './recipe-pricing';
import {customerGroups,type RecipeCustomization} from './types';
import {productFlowerColors,normalizeFlowerColors} from './colors';
import {referenceCatalogImage} from './catalog-media';
import {recipeVisual} from './visual-snapshot';
import {productMissingWithBase,recipeMissing} from './shared/catalog-readiness.cjs';
import {validQuantity} from './shared/product-selling.cjs';
import {normalizeWholesale,normalizeQuickEstimate,potTierOrder} from './shared/pricing-tables.cjs';
import {validPhone} from './contact-validation';

export async function internal(c?:Connection){
 const db=c||await database();const [p,r,s,g,b]=await Promise.all([db.query<{data:Product}>("SELECT data FROM products WHERE NOT (data ? 'deletedAt') ORDER BY id"),db.query<{data:Recipe}>("SELECT data FROM recipes WHERE NOT (data ? 'deletedAt') ORDER BY id"),db.query<{data:Settings}>('SELECT data FROM settings WHERE id=1'),db.query<{data:Guide}>('SELECT data FROM guides ORDER BY id'),db.query<{pot_id:string;base_id:string;pricing:PotBaseRule['pricing']}>('SELECT pot_id,base_id,pricing FROM pot_base_rules ORDER BY pot_id')]);
 return {products:p.rows.map(x=>x.data),recipes:r.rows.map(x=>x.data),settings:s.rows[0].data,guides:g.rows.map(x=>x.data),baseRules:b.rows.map(x=>({potId:x.pot_id,baseId:x.base_id,pricing:x.pricing}))};
}
export function calculate(items:unknown,products:Product[],settings:Settings,laborMode:LaborMode=settings.defaultLaborMode,rules:PotBaseRule[]=[],requirePot=false){try{return priceConfiguration(items,products,settings,rules,laborMode,requirePot);}catch(e){if(e instanceof ConfigurationError)throw new ShopError(e.message);throw e;}}
export function calculateForRecipe(items:unknown,recipeId:string|undefined,d:Awaited<ReturnType<typeof internal>>,requirePot=false){
 const recipe=recipeId?d.recipes.find(r=>r.id===recipeId&&r.published&&!recipeIssues(r,d).length):undefined;
 if(recipeId&&!recipe)fail('Mẫu đang được cập nhật. Hãy chọn lại.',409);
 try{return priceRecipe(items,recipe,d,requirePot);}catch(e){if(e instanceof ConfigurationError)throw new ShopError(e.message);throw e;}
}
export function validateCustomerPot(items:Choice[],products:Product[],required=false,rules:PotBaseRule[]=[]){try{return configure(items,products,rules,required);}catch(e){if(e instanceof ConfigurationError)throw new ShopError(e.message);throw e;}}
export async function publicCatalog(){return publicCatalogData(await internal());}
export async function adminCatalog(){
 const d=await internal();
 const db=await database();
 const [counts,vCounts]=await Promise.all([
  db.query<{status:string;count:string}>('SELECT status,count(*)::text AS count FROM orders GROUP BY status'),
  db.query<{count:string}>("SELECT count(*)::text AS count FROM voucher_registrations WHERE status='pending'")
 ]);
 return {...d,settings:{...d.settings,wholesale:normalizeWholesale(d.settings.wholesale),quickEstimate:normalizeQuickEstimate(d.settings.quickEstimate)},overview:{ordersByStatus:Object.fromEntries(counts.rows.map(r=>[r.status,Number(r.count)])),pendingVouchers:Number(vCounts.rows[0]?.count||0)},products:d.products.map(p=>({...p,baseRule:d.baseRules.find(r=>r.potId===p.id)||null,missing:productMissingWithBase(p,d.products,d.baseRules),issue:productIssue(p,d.products,d.baseRules)})),recipes:d.recipes.map(r=>({...r,missing:recipeMissing(r,d.products,d.baseRules),reviewed:!recipeIssues(r,d).length,issues:recipeIssues(r,d)})),review:{incompleteProducts:d.products.filter(p=>p.f!=='tt'&&productMissingWithBase(p,d.products,d.baseRules).length).length,incompleteRecipes:d.recipes.filter(r=>recipeMissing(r,d.products,d.baseRules).length).length,flowers:0,labor:false,recipes:d.recipes.filter(r=>recipeIssues(r,d).length).length}};
}

export async function createQuote(input:{items:Choice[];revision:number;recipeId?:string}){
 return (await database()).transaction(async c=>{
  await c.query('SELECT id FROM settings WHERE id=1 FOR SHARE');const d=await internal(c);
  if(input.revision!==d.settings.revision)fail('Bảng giá vừa được cập nhật. Tải lại lựa chọn trước khi tính tiếp.',409);
  const result=calculateForRecipe(input.items,input.recipeId,d),recipe=input.recipeId?d.recipes.find(r=>r.id===input.recipeId):undefined,laborMode=recipe?.laborMode||d.settings.defaultLaborMode;
  const id=randomBytes(24).toString('hex'),expiresAt=new Date(Date.now()+d.settings.quoteMinutes*60000).toISOString();
  const quote:PublicQuote={id,total:result.total,totalMin:result.totalMin??result.total,totalMax:result.totalMax??result.total,hasQuoteOnly:!!result.hasQuoteOnly,currency:'VND',expiresAt,revision:d.settings.revision,items:result.items,...(recipe?{recipe:recipeVisual(recipe,result.choices,d.products)}:{}),...(result.recipePricing?{recipePricing:result.recipePricing}:{})};
  await c.query('INSERT INTO quotes(id,public_data,private_data,expires_at,revision) VALUES($1,$2::jsonb,$3::jsonb,$4,$5)',[id,JSON.stringify(quote),JSON.stringify({choices:result.choices,laborMode,recipeId:recipe?.id,calculation:result.calculation}),expiresAt,d.settings.revision]);return quote;
 });
}

export async function saveCatalog(input:Record<string,any>){return (await database()).transaction(async c=>{
 await c.query('SELECT id FROM settings WHERE id=1 FOR UPDATE');const d=await internal(c);
 if(input.revision!==d.settings.revision)fail('Dữ liệu vừa được sửa ở nơi khác. Tải lại trước khi lưu.',409);
 const v=input.value;if(!v||typeof v!=='object'||Array.isArray(v))fail('Dữ liệu biên tập không hợp lệ.');const kind=input.kind;
 if(kind==='settings'){
  if(!['canh','goi'].includes(v.defaultLaborMode))fail('Cách tính công không hợp lệ.');
  const next:Settings={...d.settings,shopName:clean(v.shopName,'Tên cửa hàng',100),shopLogo:v.shopLogo!==undefined?(typeof v.shopLogo==='string'&&/^\/images\/[a-zA-Z0-9._/-]+$/.test(v.shopLogo.trim())&&!v.shopLogo.includes('..')?v.shopLogo.trim():imageUrl(v.shopLogo)):(d.settings.shopLogo||''),tagline:clean(v.tagline??'','Lời giới thiệu',200,false),phone:clean(v.phone??'','Điện thoại',30,false),markup:decimal(v.markup,'Tỷ lệ cộng',1000),laborPerBranch:amount(v.laborPerBranch,'Công hoàn thiện mỗi cành'),laborPackage:amount(v.laborPackage,'Công trọn gói'),defaultLaborMode:v.defaultLaborMode,laborConfirmed:v.laborConfirmed===true,round:amount(v.round,'Bước làm tròn',1e7),quoteMinutes:amount(v.quoteMinutes,'Thời hạn giá',1440),revision:d.settings.revision+1,sharedUpdatedAt:Date.now()};
 if(!next.quoteMinutes)fail('Thời hạn giá phải lớn hơn 0.');
 next.laborConfirmed=true;
 if(v.selectionGuides!==undefined){if(!v.selectionGuides||typeof v.selectionGuides!=='object'||Array.isArray(v.selectionGuides)||Object.keys(v.selectionGuides).some(g=>!customerGroups.some(group=>group===g)))fail('Hướng dẫn chọn nhóm không hợp lệ.');next.selectionGuides=Object.fromEntries(customerGroups.map(g=>[g,clean(v.selectionGuides[g]??'','Hướng dẫn '+g,1000,false)]));}
 next.zaloPhone=clean(v.zaloPhone??d.settings.zaloPhone??'','Số Zalo cửa hàng',30,false);if(next.zaloPhone&&!validPhone(next.zaloPhone))fail('Số Zalo cần từ 8 đến 15 chữ số.');next.contactHours=clean(v.contactHours??d.settings.contactHours??'','Giờ tư vấn',200,false);
 const methods=v.paymentMethods??d.settings.paymentMethods??['discuss','bank_transfer','cash_on_delivery'];
 if(!Array.isArray(methods)||!methods.length||methods.some(m=>typeof m!=='string'||!Object.hasOwn(paymentMethods,m)))fail('Chọn ít nhất một phương thức thanh toán hợp lệ.');
 next.paymentMethods=[...new Set(methods)] as Settings['paymentMethods'];next.paymentInstructions=clean(v.paymentInstructions??d.settings.paymentInstructions??'','Hướng dẫn thanh toán',2000,false);
 if(v.wholesale!==undefined){
  const w=v.wholesale;if(!w||typeof w!=='object'||Array.isArray(w))fail('Cấu hình bảng giá sỉ không hợp lệ.');
  const opt=(val:unknown,label:string,max:number)=>val==null||val===''?null:amount(val,label,max);
  const walkinMin=amount(w.walkinMinPrice,'Giá sỉ tại cửa hàng (từ)'),walkinMax=amount(w.walkinMaxPrice,'Giá sỉ tại cửa hàng (đến)');
  if(walkinMax<walkinMin)fail('Giá sỉ tại cửa hàng (đến) phải lớn hơn hoặc bằng giá từ.');
  next.wholesale={enabled:w.enabled===true,preorderBasePrice:amount(w.preorderBasePrice,'Giá sỉ đặt trước'),yellowSurcharge:amount(w.yellowSurcharge,'Phụ thu cành vàng'),walkinMinPrice:walkinMin,walkinMaxPrice:walkinMax,minPreorderDays:opt(w.minPreorderDays,'Số ngày đặt trước tối thiểu',365),minPreorderQty:opt(w.minPreorderQty,'Số lượng cành tối thiểu',100000),depositPercent:opt(w.depositPercent,'Tỷ lệ đặt cọc',100),note:clean(w.note??'','Ghi chú giá sỉ',1000,false)};
 }
 if(v.quickEstimate!==undefined){
  const q=v.quickEstimate;if(!q||typeof q!=='object'||Array.isArray(q))fail('Cấu hình bảng ước tính lên chậu không hợp lệ.');
  const pair=(a:unknown,b:unknown,label:string)=>{const min=amount(a,label+' (từ)'),max=amount(b,label+' (đến)');if(max<min)fail(label+': giá đến phải lớn hơn hoặc bằng giá từ.');return {min,max};};
  const flower=pair(q.flowerMinPrice,q.flowerMaxPrice,'Hoa lên chậu');
  const wood=pair(q.woodMinPrice,q.woodMaxPrice,'Khung giá lũa');
  const decor=pair(q.decorComboMinPrice,q.decorComboMaxPrice,'Combo trang trí');
  const tiers:Record<string,{min:number;max:number}>={};
  for(const key of potTierOrder)tiers[key]=pair(q.potTiers?.[key]?.min,q.potTiers?.[key]?.max,'Khung chậu '+key);
  next.quickEstimate={enabled:q.enabled===true,flowerMinPrice:flower.min,flowerMaxPrice:flower.max,potTiers:tiers as Settings['quickEstimate'] extends infer T?T extends {potTiers:infer P}?P:never:never,woodMinPrice:wood.min,woodMaxPrice:wood.max,decorComboMinPrice:decor.min,decorComboMaxPrice:decor.max,note:clean(q.note??'','Ghi chú bảng ước tính',1000,false)};
 }
 if(next.shopLogo)await referenceCatalogImage(c,next.shopLogo);
 await c.query('UPDATE settings SET data=$1::jsonb WHERE id=1',[JSON.stringify(next)]);
 }else if(kind==='product'){
  const id=clean(v.id,'Mã sản phẩm',80);if(!/^[\w-]+$/.test(id)||!groups.includes(v.f))fail('Sản phẩm không hợp lệ.');
  const old=d.products.find(p=>p.id===id);if(d.baseRules.some(r=>r.baseId===id)&&v.f!=='base')fail('Đế đang được chậu sử dụng. Hãy bỏ liên kết đế trước khi đổi nhóm.');
  const p:Product={id,f:v.f,name:clean(v.name??'','Tên sản phẩm',150,false),price:v.price==null||v.price===''?null:amount(v.price,'Đơn giá vốn'),unit:['chau','base'].includes(v.f)?'cái':clean(v.unit??(v.f==='lan'?'cành':''),'Đơn vị',30,false),img:imageUrl(v.img),selectionGuide:clean(v.selectionGuide??old?.selectionGuide??'','Hướng dẫn chọn sản phẩm',2000,false),description:clean(v.description??'','Mô tả',2000,false),color:clean(v.color??'','Màu sắc',80,false),size:clean(v.size??'','Quy cách',150,false),active:v.f!=='tt'&&v.active===true,priceConfirmed:v.priceConfirmed===true,...(old?.sourceLabel?{sourceLabel:old.sourceLabel}:{}),...(old?.legacyPricing?{legacyPricing:old.legacyPricing}:{})};
 if(v.pricingMode!==undefined&&!['cost','fixed','range','quote'].includes(v.pricingMode))fail('Cách tính giá không hợp lệ.');p.pricingMode=v.pricingMode??old?.pricingMode??'cost';
 p.salePrice=v.salePrice==null||v.salePrice===''?null:amount(v.salePrice,'Giá bán cố định');
 p.salePriceMin=v.salePriceMin==null||v.salePriceMin===''?null:amount(v.salePriceMin,'Giá bán từ');
 p.salePriceMax=v.salePriceMax==null||v.salePriceMax===''?null:amount(v.salePriceMax,'Giá bán đến');
 if(p.salePriceMin!=null&&p.salePriceMax!=null&&p.salePriceMax<p.salePriceMin)fail('Khung giá bán chưa hợp lệ: giá đến phải lớn hơn hoặc bằng giá từ.');
 p.includesLabor=p.f==='lan'&&v.includesLabor===true;
 if(p.f==='chau'){
  const tier=v.potTier===undefined?(old?.potTier||''):String(v.potTier||'');
  if(tier&&!potTierOrder.includes(tier as any))fail('Phân hạng chậu không hợp lệ.');
  if(tier)p.potTier=tier as Product['potTier'];
 }
 if(v.quantityStep!=null&&v.quantityStep!==''){const step=decimal(v.quantityStep,'Bước số lượng',10000);if(step<0.000001||Math.abs(step*1e6-Math.round(step*1e6))>1e-7||['chau','base'].includes(p.f)&&step!==1)fail('Bước số lượng tối thiểu 0,000001; chậu và đế dùng bước 1.');p.quantityStep=step;}
 p.packageLabor=p.f==='lan'&&v.packageLabor===true;p.branchesPerUnit=p.f==='lan'&&v.branchesPerUnit!=null&&v.branchesPerUnit!==''?amount(v.branchesPerUnit,'Số cành trong một đơn vị',10000):null;
 await referenceCatalogImage(c,p.img);
 p.priceConfirmed=true;
 if(p.f==='lan'){
  if(v.flowerColors!==undefined&&(!Array.isArray(v.flowerColors)||normalizeFlowerColors(v.flowerColors).length!==v.flowerColors.length))fail('Chọn màu hoa từ danh sách chuẩn, không nhập màu trùng hoặc không hợp lệ.');
  p.flowerColors=v.flowerColors===undefined?productFlowerColors({...p,...(old?.flowerColors?{flowerColors:old.flowerColors}:{})}):normalizeFlowerColors(v.flowerColors);
 }
 if(!old&&(await c.query('SELECT id FROM products WHERE id=$1',[id])).rows.length)fail('Mã sản phẩm đã được dùng trong lịch sử. Hãy dùng mã mới.');
 if(p.f==='decor'){if(!Object.hasOwn(decorKinds,v.decorKind))fail('Chọn loại cây lá / decor.');p.decorKind=v.decorKind;}
  await c.query('INSERT INTO products(id,data) VALUES($1,$2::jsonb) ON CONFLICT(id) DO UPDATE SET data=EXCLUDED.data',[id,JSON.stringify(p)]);
  if(p.f!=='chau')await c.query('DELETE FROM pot_base_rules WHERE pot_id=$1',[id]);
  else if('baseRule'in v){
   if(!v.baseRule?.baseId)await c.query('DELETE FROM pot_base_rules WHERE pot_id=$1',[id]);
   else{const baseId=clean(v.baseRule.baseId,'Đế đi kèm',80),base=d.products.find(b=>b.id===baseId&&b.f==='base');if(!base||baseId===id)fail('Chọn một sản phẩm đế hợp lệ.');if(!['included','separate'].includes(v.baseRule.pricing))fail('Cách tính giá đế không hợp lệ.');await c.query('INSERT INTO pot_base_rules(pot_id,base_id,pricing) VALUES($1,$2,$3) ON CONFLICT(pot_id) DO UPDATE SET base_id=EXCLUDED.base_id,pricing=EXCLUDED.pricing',[id,baseId,v.baseRule.pricing]);}
  }
 }else if(kind==='recipe'){
  const id=clean(v.id,'Mã mẫu',80);if(!/^[\w-]+$/.test(id)||!['canh','goi'].includes(v.laborMode)||!Array.isArray(v.items)||v.items.length>800)fail('Mẫu hoặc thành phần không hợp lệ.');
  const seen=new Set<string>();const items:Choice[]=v.items.map((i:Choice)=>{const product=d.products.find(p=>p.id===i?.productId&&!['tt','base'].includes(p.f));if(!product||seen.has(i.productId)||!validQuantity(product,i.quantity))fail('Thành phần mẫu không hợp lệ.');seen.add(i.productId);return {productId:i.productId,quantity:i.quantity};});
  const old=d.recipes.find(r=>r.id===id);const r:Recipe={id,name:clean(v.name??'','Tên mẫu',150,false),...(old?.sourceLabel?{sourceLabel:old.sourceLabel}:{}),subtitle:clean(v.subtitle??'','Quy cách',2000,false),occasion:clean(v.occasion??'','Dịp sử dụng',100,false),space:clean(v.space??'','Vị trí đặt',100,false),colors:clean(v.colors??'','Màu hoa',200,false),image:imageUrl(v.image),published:v.published===true,featured:v.featured===true,reviewed:v.reviewed===true,laborMode:v.laborMode,items,...(old?.legacyItems?{legacyItems:old.legacyItems}:{})};
 await referenceCatalogImage(c,r.image);
 r.salePrice=Object.hasOwn(v,'salePrice')?(v.salePrice==null||v.salePrice===''?null:amount(v.salePrice,'Giá bán trọn mẫu')):old?.salePrice??null;
 if(Object.hasOwn(v,'customization')){
  const p=v.customization;if(!p||typeof p!=='object'||!Array.isArray(p.allowedGroups)||p.allowedGroups.some((g:unknown)=>!customerGroups.some(group=>group===g)))fail('Nhóm được tùy chỉnh không hợp lệ.');
  const optional=(key:string,label:string,max=10000)=>p[key]==null||p[key]===''?null:amount(p[key],label,max);
  const policy:RecipeCustomization={allowedGroups:[...new Set(p.allowedGroups)] as RecipeCustomization['allowedGroups'],minBranches:optional('minBranches','Số cành tối thiểu'),maxBranches:optional('maxBranches','Số cành tối đa'),minPrice:optional('minPrice','Giá tối thiểu sau tùy chỉnh',1e9)};
  if(policy.minBranches!=null&&policy.maxBranches!=null&&policy.minBranches>policy.maxBranches)fail('Số cành tối đa cần lớn hơn hoặc bằng số cành tối thiểu.');r.customization=policy;
 }else if(old?.customization)r.customization=old.customization;
 r.staffPublished=v.staffPublished===undefined?(old?.staffPublished??r.published):v.staffPublished===true;
 if(v.internalDetails!==undefined){
  const details=v.internalDetails;if(!details||!Array.isArray(details.optionalProductIds)||details.optionalProductIds.some((id:unknown)=>typeof id!=='string'||!/^[\w-]{1,80}$/.test(id)))fail('Thành phần tùy chọn cho sale không hợp lệ.');
  r.internalDetails={...old?.internalDetails,steps:clean(details.steps??'','Các bước thực hiện',6000,false),notes:clean(details.notes??'','Lưu ý nội bộ',2000,false),verified:details.verified===true,optionalProductIds:r.items.filter(i=>details.optionalProductIds.includes(i.productId)).map(i=>i.productId)};
 }else if(old?.internalDetails)r.internalDetails=old.internalDetails;

 r.reviewed=!recipeIssues(r,d).length;
 if(!old&&(await c.query('SELECT id FROM recipes WHERE id=$1',[id])).rows.length)fail('Mã mẫu đã được dùng trong lịch sử. Hãy dùng mã mới.');
  await c.query('INSERT INTO recipes(id,data) VALUES($1,$2::jsonb) ON CONFLICT(id) DO UPDATE SET data=EXCLUDED.data',[id,JSON.stringify(r)]);
 }else fail('Loại dữ liệu không hợp lệ.');
 if(kind!=='settings')await c.query("UPDATE settings SET data=jsonb_set(jsonb_set(data,'{revision}',to_jsonb($1::integer)),'{sharedUpdatedAt}',to_jsonb($2::bigint)) WHERE id=1",[d.settings.revision+1,Date.now()]);
 const next=await internal(c),before=kind==='settings'?d.settings:kind==='product'?d.products.find(p=>p.id===v.id):d.recipes.find(r=>r.id===v.id),after=kind==='settings'?next.settings:kind==='product'?next.products.find(p=>p.id===v.id):next.recipes.find(r=>r.id===v.id);
 await recordAudit(c,{entity:kind,id:kind==='settings'?'1':v.id,name:kind==='settings'?'Thông số cửa hàng':v.name||v.id,operation:before?'update':'create',action:(before?'Chỉnh sửa ':'Thêm ')+(kind==='settings'?'thông số':kind==='product'?'sản phẩm':'mẫu chậu'),before:before?{...before,...(kind==='product'?{baseRule:d.baseRules.find(r=>r.potId===v.id)||null}:{})}:undefined,after:{...after,...(kind==='product'?{baseRule:next.baseRules.find(r=>r.potId===v.id)||null}:{})}});return {ok:true};
});}

export async function deleteCatalog(input:Record<string,any>){return(await database()).transaction(async c=>{
 await c.query('SELECT id FROM settings WHERE id=1 FOR UPDATE');const d=await internal(c);
 if(input.revision!==d.settings.revision)fail('Danh mục vừa thay đổi. Tải lại trước khi xóa.',409);
 if(!['product','recipe'].includes(input.kind))fail('Chỉ xóa sản phẩm hoặc mẫu chậu.');
 const id=clean(input.id,'Mã mục',80),kind=input.kind as 'product'|'recipe',old=kind==='product'?d.products.find(p=>p.id===id):d.recipes.find(r=>r.id===id);
 if(!old)fail('Không tìm thấy mục cần xóa.',404);
 let affectedRecipes:{id:string;name:string}[]=[];
 if(kind==='product'){
  affectedRecipes=d.recipes.filter(r=>r.items.some(i=>i.productId===id)).map(r=>({id:r.id,name:r.name||r.id}));
  await c.query('DELETE FROM pot_base_rules WHERE pot_id=$1 OR base_id=$1',[id]);
 }
 await c.query('UPDATE '+(kind==='product'?'products':'recipes')+' SET data=$2::jsonb WHERE id=$1',[id,JSON.stringify({...old,deletedAt:new Date().toISOString(),...(kind==='product'?{active:false}:{published:false})})]);
 await c.query("UPDATE settings SET data=jsonb_set(jsonb_set(data,'{revision}',to_jsonb($1::integer)),'{sharedUpdatedAt}',to_jsonb($2::bigint)) WHERE id=1",[d.settings.revision+1,Date.now()]);
 await recordAudit(c,{entity:kind,id,name:old.name||id,operation:'delete',action:kind==='product'?'Xóa sản phẩm':'Xóa mẫu chậu',before:{...old,...(kind==='product'?{baseRule:d.baseRules.find(r=>r.potId===id)||null}:{})}});
 return {ok:true,affectedRecipes};
});}
