import type {Choice,Product,Settings,Recipe,PotBaseRule,Catalog,PublicProduct,PublicRecipe} from './types';
import {priceConfiguration} from './configuration';

export type InternalCatalog={products:Product[];recipes:Recipe[];settings:Settings;baseRules:PotBaseRule[];guides:unknown[]};
export function productIssue(p:Product,products:Product[],rules:PotBaseRule[]):string|undefined{
 if(!p.active)return 'Đã ngừng nhận đặt';if(p.f==='tt')return 'Đã gộp trong công hoàn thiện';
 const rule=rules.find(r=>r.potId===p.id);if(rule){const base=products.find(b=>b.id===rule.baseId&&b.f==='base');if(!base||!base.active)return 'Đế bắt buộc đã ngừng bán';}
 return undefined;
}
export function publicCatalogData(d:InternalCatalog):Catalog{
 const products:PublicProduct[]=d.products.filter(p=>p.active&&p.f!=='tt').map(p=>{
  const issue=productIssue(p,d.products,d.baseRules),rule=d.baseRules.find(r=>r.potId===p.id),base=rule&&d.products.find(b=>b.id===rule.baseId);
  return {id:p.id,f:p.f,name:p.name,unit:p.unit,img:p.img,description:p.description,color:p.color,size:p.size,decorKind:p.decorKind,unitPrice:Math.round(p.price*(1+d.settings.markup/100)),available:!issue,...(issue?{unavailableReason:'Lựa chọn đang được cửa hàng cập nhật'}:{}),...(base&&rule?{requiredBase:{id:base.id,name:base.name,img:base.img,included:rule.pricing==='included',unitPrice:rule.pricing==='included'?0:Math.round(base.price*(1+d.settings.markup/100)),available:base.active}}:{})};
 });
 const recipes:PublicRecipe[]=d.recipes.filter(r=>r.published).map(r=>{
  const safe={id:r.id,name:r.name,subtitle:r.subtitle,occasion:r.occasion,space:r.space,colors:r.colors,image:r.image,published:r.published,featured:r.featured};let price:number|null=null,branchCount=r.items.reduce((n,i)=>n+(d.products.find(p=>p.id===i.productId)?.f==='lan'?i.quantity:0),0);
  try{const q=priceConfiguration(r.items,d.products,d.settings,d.baseRules,r.laborMode,true);price=q.total;branchCount=q.branchCount;}catch{}
  return {...safe,items:r.items.filter(i=>d.products.find(p=>p.id===i.productId)?.f!=='base'),price,branchCount,available:price!==null};
 });
 return {shop:{shopName:d.settings.shopName,tagline:d.settings.tagline,phone:d.settings.phone,revision:d.settings.revision,acceptingRequests:true,paymentMethods:d.settings.paymentMethods||['discuss','bank_transfer','cash_on_delivery'],paymentInstructions:d.settings.paymentInstructions||''},products,recipes};
}

export function recipeIssues(r:Recipe,d:InternalCatalog){const errors:string[]=[];try{priceConfiguration(r.items,d.products,d.settings,d.baseRules,r.laborMode,true);}catch(e){errors.push((e as Error).message);}return errors;}
