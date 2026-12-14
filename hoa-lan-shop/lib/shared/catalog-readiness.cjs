'use strict';
const groups=['lan','chau','go','decor','base','tt'];
function productMissing(p){
 const missing=[];
 if(!p||typeof p.name!=='string'||!p.name.trim())missing.push('Tên sản phẩm');
 if(!groups.includes(p?.f))missing.push('Nhóm thành phần');
 if(!p||typeof p.unit!=='string'||!p.unit.trim())missing.push('Đơn vị bán');
 if(typeof p?.price!=='number'||!Number.isSafeInteger(p.price)||p.price<0||p.price>1e9)missing.push('Giá vốn');
 return missing;
}
function productMissingWithBase(p,products,rules=[]){
 const missing=productMissing(p),rule=rules.find(r=>r.potId===p?.id);
 if(rule){const base=products.find(b=>b.id===rule.baseId&&b.f==='base');if(!base||productMissing(base).length)missing.push('Thông tin đế bắt buộc');}
 return missing;
}
function recipeMissing(r,products,rules=[]){
 const missing=[];if(typeof r?.name!=='string'||!r.name.trim())missing.push('Tên mẫu chậu');
 const items=Array.isArray(r?.items)?r.items:[],get=i=>products.find(p=>p.id===i.productId),flowers=items.filter(i=>get(i)?.f==='lan'),pots=items.filter(i=>get(i)?.f==='chau');
 if(!flowers.length)missing.push('Ít nhất một cành hoa chính');
 if(pots.length!==1||pots[0]?.quantity!==1)missing.push('Đúng một chậu / bình');
 const optional=r?.internalDetails?.optionalProductIds||[];
 if(r?.staffPublished&&flowers.length&&!flowers.some(i=>!optional.includes(i.productId)))missing.push('Hoa chính bắt buộc cho sale');
 if(r?.staffPublished&&pots.length===1&&optional.includes(pots[0].productId))missing.push('Chậu bắt buộc cho sale');
 const unfinished=items.map(i=>{const p=get(i),fields=productMissingWithBase(p,products,rules);return !p?i.productId+' (không còn trong danh mục)':fields.length?(p.name||p.id)+' ('+fields.join(', ')+')':'';}).filter(Boolean);
 if(unfinished.length)missing.push('Thành phần cần bổ sung: '+unfinished.slice(0,3).join('; ')+(unfinished.length>3?'; và '+(unfinished.length-3)+' thành phần khác':''));
 if(items.some(i=>typeof i.quantity!=='number'||!Number.isFinite(i.quantity)||i.quantity<=0||i.quantity>10000||(['lan','chau','base'].includes(get(i)?.f)&&!Number.isInteger(i.quantity))))missing.push('Số lượng thành phần hợp lệ');
 if(!['canh','goi'].includes(r?.laborMode))missing.push('Cách tính công');
 return missing;
}
module.exports={productMissing,productMissingWithBase,recipeMissing};
