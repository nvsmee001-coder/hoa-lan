import type {Choice,Product,Settings,Recipe,PotBaseRule,Catalog,PublicProduct,PublicRecipe} from './types';
import {priceRecipe} from './recipe-pricing';
import {productFlowerColors,recipeFlowerColors,colorLabel} from './colors';

import {unitPriceRange} from './shared/product-selling.cjs';
import {normalizeWholesale,normalizeQuickEstimate} from './shared/pricing-tables.cjs';
import {productMissingWithBase,recipeMissing} from './shared/catalog-readiness.cjs';
export type InternalCatalog={products:Product[];recipes:Recipe[];settings:Settings;baseRules:PotBaseRule[];guides:unknown[]};
export function productIssue(p:Product,products:Product[],rules:PotBaseRule[]):string|undefined{
 const missing=productMissingWithBase(p,products,rules);if(missing.length)return 'Thiếu: '+missing.join(', ');
 if(!p.active)return 'Đã ngừng nhận đặt';if(p.f==='tt')return 'Đã gộp trong công hoàn thiện';
 const rule=rules.find(r=>r.potId===p.id);if(rule){const base=products.find(b=>b.id===rule.baseId&&b.f==='base');if(!base||!base.active)return 'Đế bắt buộc đã ngừng bán';}
 return undefined;
}
export function publicCatalogData(d:InternalCatalog):Catalog{
 const products:PublicProduct[]=d.products.filter(p=>p.active&&p.f!=='tt'&&!productMissingWithBase(p,d.products,d.baseRules).length).map(p=>{
  const issue=productIssue(p,d.products,d.baseRules),rule=d.baseRules.find(r=>r.potId===p.id),base=rule&&d.products.find(b=>b.id===rule.baseId);
  const pr=unitPriceRange(p,d.settings.markup),br=base&&rule?unitPriceRange(base,d.settings.markup):null;
  const priceKind:'fixed'|'range'|'quote'=pr.quoteOnly?'quote':pr.min!==pr.max?'range':'fixed';
  return {id:p.id,f:p.f,name:p.name,unit:p.unit,img:p.img,description:p.description,color:p.color,flowerColors:p.f==='lan'?productFlowerColors(p):[],size:p.size,decorKind:p.decorKind,...(p.f==='chau'&&p.potTier?{potTier:p.potTier}:{}),selectionGuide:p.selectionGuide||'',quantityStep:p.quantityStep,unitPrice:pr.min,unitPriceMin:pr.min,unitPriceMax:pr.max,priceKind,available:!issue,...(issue?{unavailableReason:'Lựa chọn đang được cửa hàng cập nhật'}:{}),...(base&&rule&&br?{requiredBase:{id:base.id,name:base.name,img:base.img,included:rule.pricing==='included',unitPrice:rule.pricing==='included'?0:br.min,unitPriceMin:rule.pricing==='included'?0:br.min,unitPriceMax:rule.pricing==='included'?0:br.max,quoteOnly:rule.pricing==='included'?false:br.quoteOnly,available:base.active}}:{})};
 });
 const recipes:PublicRecipe[]=d.recipes.filter(r=>r.published&&!recipeMissing(r,d.products,d.baseRules).length).map(r=>{
  const colorInfo=recipeFlowerColors(r,d.products);
  const safe={id:r.id,name:r.name,subtitle:r.subtitle,occasion:r.occasion,space:r.space,colors:colorLabel(colorInfo.ids),flowerColors:colorInfo.ids,colorComplete:colorInfo.complete,image:r.image,published:r.published,featured:r.featured,...(r.customization?{customization:r.customization}:{})};let branchCountKnown=true;let price:number|null=null,priceMin:number|null=null,priceMax:number|null=null,hasQuoteOnly=false,branchCount=r.items.reduce((n,i)=>n+(d.products.find(p=>p.id===i.productId)?.f==='lan'?i.quantity:0),0);
  try{const q=priceRecipe(r.items,r,d,true);price=q.total;priceMin=q.totalMin??q.total;priceMax=q.totalMax??q.total;hasQuoteOnly=!!q.hasQuoteOnly;branchCount=q.branchCount;branchCountKnown=q.branchCountKnown;}catch{}
  return {...safe,items:r.items.filter(i=>d.products.find(p=>p.id===i.productId)?.f!=='base'),price,priceMin,priceMax,hasQuoteOnly,branchCount,branchCountKnown,available:price!==null,pricingMode:r.salePrice!=null?'bundle':'components'};
 });
 return {shop:{shopName:d.settings.shopName,shopLogo:d.settings.shopLogo||'',tagline:d.settings.tagline,phone:d.settings.phone,zaloPhone:d.settings.zaloPhone||'',contactHours:d.settings.contactHours||'',revision:d.settings.revision,acceptingRequests:true,paymentMethods:d.settings.paymentMethods||['discuss','bank_transfer','cash_on_delivery'],paymentInstructions:d.settings.paymentInstructions||'',selectionGuides:d.settings.selectionGuides,wholesale:normalizeWholesale(d.settings.wholesale),quickEstimate:normalizeQuickEstimate(d.settings.quickEstimate)},products,recipes};
}

export function recipeIssues(r:Recipe,d:InternalCatalog){const errors:string[]=recipeMissing(r,d.products,d.baseRules);if(errors.length)return errors;try{priceRecipe(r.items,r,d,true);}catch(e){errors.push((e as Error).message);}return errors;}
