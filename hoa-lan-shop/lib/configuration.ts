import type {Choice,Product,PotBaseRule,Settings,LaborMode,QuoteItem} from './types';

import {productMissingWithBase} from './shared/catalog-readiness.cjs';
export class ConfigurationError extends Error{}
function fail(message:string):never{throw new ConfigurationError(message);}

export function configure(input:unknown,products:Product[],rules:PotBaseRule[],requirePot=false){
 if(!Array.isArray(input)||!input.length||input.length>800)fail('Hãy chọn ít nhất một thành phần.');
 const seen=new Set<string>();const choices:Choice[]=[];
 for(const i of input){
  if(!i||typeof i.productId!=='string'||seen.has(i.productId))fail('Thành phần bị trùng hoặc không hợp lệ.');seen.add(i.productId);
  const p=products.find(p=>p.id===i.productId);if(!p||!p.active||p.f==='tt'||productMissingWithBase(p,products,rules).length)fail('Một lựa chọn đã ngừng nhận đặt. Hãy tải lại danh mục.');
  const q=i.quantity;if(typeof q!=='number'||!Number.isFinite(q)||q<=0||q>10000||(['lan','chau','base'].includes(p.f)&&!Number.isInteger(q)))fail('Số lượng '+p.name+' không hợp lệ.');
  choices.push({productId:p.id,quantity:q});
 }
 const pots=choices.filter(i=>products.find(p=>p.id===i.productId)!.f==='chau');
 if(pots.length>1||pots.some(i=>i.quantity!==1))fail('Mỗi chậu lan chỉ chọn một chậu / bình, số lượng 1.');
 if(requirePot&&!pots.length)fail('Hãy chọn một chậu trước khi gửi yêu cầu.');
 if(requirePot&&!choices.some(i=>products.find(p=>p.id===i.productId)!.f==='lan'))fail('Chậu lan cần ít nhất một cành hoa chính.');
 const rule=pots.length?rules.find(r=>r.potId===pots[0].productId):undefined;
 const supplied=choices.filter(i=>products.find(p=>p.id===i.productId)!.f==='base');
 if(supplied.some(i=>!rule||i.productId!==rule.baseId||i.quantity!==1))fail('Đế không phù hợp với chậu đã chọn.');
 if(rule){const base=products.find(p=>p.id===rule.baseId);if(!base||base.f!=='base'||!base.active||productMissingWithBase(base,products,rules).length)fail('Đế đi kèm đang ngừng nhận đặt. Hãy chọn chậu khác.');if(!supplied.length)choices.push({productId:base.id,quantity:1});}
 return {choices,rule};
}

export function priceConfiguration(input:unknown,products:Product[],settings:Settings,rules:PotBaseRule[]=[],mode:LaborMode=settings.defaultLaborMode,requirePot=false){
 if(!['canh','goi'].includes(mode))fail('Cách tính công không hợp lệ.');
 const {choices,rule}=configure(input,products,rules,requirePot),factor=1+settings.markup/100;
 let componentCost=0;const branchCount=choices.reduce((n,i)=>n+(products.find(p=>p.id===i.productId)!.f==='lan'?i.quantity:0),0);
 const items:QuoteItem[]=choices.map(i=>{const p=products.find(p=>p.id===i.productId)!;const included=p.f==='base'&&rule?.pricing==='included';const unitCost=included?0:p.price!;componentCost+=unitCost*i.quantity;return {productId:p.id,name:p.name,img:p.img||'',quantity:i.quantity,unit:p.unit,group:p.f,unitPrice:Math.round(unitCost*factor),lineTotal:Math.round(unitCost*i.quantity*factor),...(p.f==='base'?{automatic:true,includedInPot:included}:{})};});
 const laborCost=mode==='goi'?settings.laborPackage:branchCount*settings.laborPerBranch;
 const cost=componentCost+laborCost,raw=Math.round(cost*factor),total=settings.round?Math.ceil(raw/settings.round)*settings.round:raw;
 if(!Number.isSafeInteger(total)||total<0)fail('Giá cấu hình vượt giới hạn.');
 return {total,cost,branchCount,choices,items,calculation:{componentCost,laborCost,laborMode:mode,branchCount,cost,markup:settings.markup,round:settings.round,raw,total,baseRule:rule||null,products:choices.map(i=>({product:products.find(p=>p.id===i.productId),quantity:i.quantity}))}};
}
