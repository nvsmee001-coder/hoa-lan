(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.LanProductSelling=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const unitOptions=['cành','cây','kg','bộ','gói','cái','bó','mét'];
 const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const fixed=p=>p?.pricingMode==='fixed';
 const inputStep=p=>p.quantityStep??(['lan','chau','base'].includes(p.f)?1:'any');
 const increment=p=>p.quantityStep??1;
 function validQuantity(p,q,zero=false){if(typeof q!=='number'||!Number.isFinite(q)||q<(zero?0:Number.MIN_VALUE)||q>10000)return false;if(['chau','base'].includes(p.f))return Number.isInteger(q);const step=inputStep(p);return step==='any'||Math.abs(q/step-Math.round(q/step))<1e-7;}
 function branches(p){return p.branchesPerUnit!=null?p.branchesPerUnit:normalize(p.unit)==='canh'?1:null;}
 function flowerCounts(entries){let branchCount=0,branchCountKnown=true,hasMainFlowers=false;for(const {product:p,quantity:q} of entries)if(p.f==='lan'&&q>0){hasMainFlowers=true;const n=branches(p);if(n==null)branchCountKnown=false;else branchCount+=n*q;}return {branchCount,branchCountKnown,hasMainFlowers};}
 function unitPrice(p,markup){return fixed(p)?p.salePrice:Math.round(p.price*(1+markup/100));}
 function priceEntries(entries,settings,mode){
  const counts=flowerCounts(entries),laborMode=entries.some(e=>e.product.f==='lan'&&e.product.packageLabor)?'goi':mode,factor=1+settings.markup/100;
  let componentCost=0,regularCost=0,fixedTotal=0,costKnown=true;
  const rows=entries.map(({product:p,quantity:q,included=false})=>{const cost=included?0:(p.price??0);if(!included&&p.price==null)costKnown=false;componentCost+=cost*q;let sale;if(!included&&fixed(p)){sale=p.salePrice*q;fixedTotal+=sale;}else{sale=cost*q*factor;regularCost+=cost*q;}return {unitPrice:included?0:unitPrice(p,settings.markup),lineTotal:Math.round(sale)};});
  const laborUnitPrice=laborMode==='goi'?settings.laborPackage:(settings.laborPerBranch??settings.laborPerPlant),laborQuantity=laborMode==='goi'?1:counts.branchCount,laborCost=laborQuantity*laborUnitPrice;
  const cost=componentCost+laborCost,raw=Math.round((regularCost+laborCost)*factor+fixedTotal),total=settings.round?Math.ceil(raw/settings.round)*settings.round:raw;
  return {...counts,total,cost,costKnown,regularCost,fixedTotal,componentCost,laborCost,laborMode,laborUnitPrice,laborQuantity,raw,rows};
 }
 return {unitOptions,fixed,inputStep,increment,validQuantity,branches,flowerCounts,unitPrice,priceEntries};
});
