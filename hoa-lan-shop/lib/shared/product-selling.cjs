(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.LanProductSelling=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const unitOptions=['cành','cây','khúc','kg','bộ','gói','cái','bó','mét'];
 const pricingModes=['cost','fixed','range','quote'];
 const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const fixed=p=>p?.pricingMode==='fixed';
 const ranged=p=>p?.pricingMode==='range';
 const quoteOnly=p=>p?.pricingMode==='quote';
 const directPrice=p=>fixed(p)||ranged(p);
 const inputStep=p=>p.quantityStep??(['lan','chau','base'].includes(p.f)?1:'any');
 const increment=p=>p.quantityStep??1;
 function validQuantity(p,q,zero=false){if(typeof q!=='number'||!Number.isFinite(q)||q<(zero?0:Number.MIN_VALUE)||q>10000)return false;if(['chau','base'].includes(p.f))return Number.isInteger(q);const step=inputStep(p);return step==='any'||Math.abs(q/step-Math.round(q/step))<1e-7;}
 function branches(p){return p.branchesPerUnit!=null?p.branchesPerUnit:normalize(p.unit)==='canh'?1:null;}
 function flowerCounts(entries){let branchCount=0,billableBranchCount=0,branchCountKnown=true,hasMainFlowers=false,allIncludeLabor=true;for(const {product:p,quantity:q} of entries)if(p.f==='lan'&&q>0){hasMainFlowers=true;if(!p.includesLabor)allIncludeLabor=false;const n=branches(p);if(n==null){if(!p.includesLabor)branchCountKnown=false;}else{branchCount+=n*q;if(!p.includesLabor)billableBranchCount+=n*q;}}return {branchCount,billableBranchCount,branchCountKnown,hasMainFlowers,allFlowersIncludeLabor:hasMainFlowers&&allIncludeLabor};}
 function unitPriceRange(p,markup){
  if(quoteOnly(p))return {min:null,max:null,quoteOnly:true};
  if(ranged(p))return {min:p.salePriceMin,max:p.salePriceMax,quoteOnly:false};
  if(fixed(p))return {min:p.salePrice,max:p.salePrice,quoteOnly:false};
  const v=Math.round((p.price??0)*(1+markup/100));
  return {min:v,max:v,quoteOnly:false};
 }
 function unitPrice(p,markup){return unitPriceRange(p,markup).min;}
 function priceEntries(entries,settings,mode){
  const counts=flowerCounts(entries),laborMode=entries.some(e=>e.product.f==='lan'&&!e.product.includesLabor&&e.product.packageLabor)?'goi':mode,factor=1+settings.markup/100;
  let componentCost=0,regularCost=0,fixedMinTotal=0,fixedMaxTotal=0,costKnown=true,hasQuoteOnly=false;
  const rows=entries.map(({product:p,quantity:q,included=false})=>{
   if(!included&&quoteOnly(p)){hasQuoteOnly=true;costKnown=false;return {unitPrice:null,unitPriceMin:null,unitPriceMax:null,lineTotal:null,lineTotalMin:null,lineTotalMax:null,quoteOnly:true};}
   const cost=included?0:(p.price??0);
   if(!included&&p.price==null)costKnown=false;
   componentCost+=cost*q;
   if(!included&&ranged(p)){
    const min=p.salePriceMin,max=p.salePriceMax;
    fixedMinTotal+=min*q;fixedMaxTotal+=max*q;
    return {unitPrice:min,unitPriceMin:min,unitPriceMax:max,lineTotal:Math.round(min*q),lineTotalMin:Math.round(min*q),lineTotalMax:Math.round(max*q),quoteOnly:false};
   }
   if(!included&&fixed(p)){
    const sale=p.salePrice*q;
    fixedMinTotal+=sale;fixedMaxTotal+=sale;
    return {unitPrice:p.salePrice,unitPriceMin:p.salePrice,unitPriceMax:p.salePrice,lineTotal:Math.round(sale),lineTotalMin:Math.round(sale),lineTotalMax:Math.round(sale),quoteOnly:false};
   }
   const sale=cost*q*factor;
   regularCost+=cost*q;
   const u=included?0:unitPrice(p,settings.markup);
   return {unitPrice:u,unitPriceMin:u,unitPriceMax:u,lineTotal:Math.round(sale),lineTotalMin:Math.round(sale),lineTotalMax:Math.round(sale),quoteOnly:false};
  });
  const laborUnitPrice=laborMode==='goi'?settings.laborPackage:(settings.laborPerBranch??settings.laborPerPlant);
  const laborQuantity=counts.allFlowersIncludeLabor?0:(laborMode==='goi'?1:counts.billableBranchCount);
  const laborCost=laborQuantity*laborUnitPrice;
  const cost=componentCost+laborCost;
  const rawMin=Math.round((regularCost+laborCost)*factor+fixedMinTotal);
  const rawMax=Math.round((regularCost+laborCost)*factor+fixedMaxTotal);
  const totalMin=settings.round?Math.ceil(rawMin/settings.round)*settings.round:rawMin;
  const totalMax=settings.round?Math.ceil(rawMax/settings.round)*settings.round:rawMax;
  return {...counts,total:totalMin,totalMin,totalMax,isRange:totalMax>totalMin,hasQuoteOnly,cost,costKnown,regularCost,fixedTotal:fixedMinTotal,fixedMinTotal,fixedMaxTotal,componentCost,laborCost,laborMode,laborUnitPrice,laborQuantity,raw:rawMin,rawMin,rawMax,rows};
 }
 return {unitOptions,pricingModes,fixed,ranged,quoteOnly,directPrice,inputStep,increment,validQuantity,branches,flowerCounts,unitPriceRange,unitPrice,priceEntries};
});
