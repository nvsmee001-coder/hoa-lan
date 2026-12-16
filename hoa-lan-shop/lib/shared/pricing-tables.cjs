(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.LanPricingTables=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const potTiers={small:'Chậu nhỏ',medium:'Chậu vừa',large:'Chậu lớn',vip:'Chậu VIP'};
 const potTierOrder=['small','medium','large','vip'];
 const branchPresets=[3,5,7,9,10,15,20,30,50];
 const wholesalePresets=[10,20,50,100,200,500,1000];
 const defaultWholesale={
  enabled:true,
  preorderBasePrice:125000,
  yellowSurcharge:5000,
  walkinMinPrice:190000,
  walkinMaxPrice:200000,
  minPreorderDays:null,
  minPreorderQty:null,
  depositPercent:null,
  note:'Giá sỉ cành trần, chưa gồm chậu, trang trí và phí vận chuyển.'
 };
 const defaultQuickEstimate={
  enabled:true,
  flowerMinPrice:280000,
  flowerMaxPrice:350000,
  potTiers:{
   small:{min:200000,max:500000},
   medium:{min:500000,max:1500000},
   large:{min:1500000,max:3000000},
   vip:{min:3000000,max:5000000}
  },
  woodMinPrice:2000000,
  woodMaxPrice:5000000,
  decorComboMinPrice:100000,
  decorComboMaxPrice:300000,
  note:'Giá ước tính theo từng khung sản phẩm, chưa gồm phí vận chuyển. Cửa hàng chốt theo cây và chậu thực tế.'
 };
 function intOr(v,fallback){return typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:fallback;}
 function optInt(v,max=1e9){return typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=max?v:null;}
 function normalizeWholesale(v){
  const src=v&&typeof v==='object'?v:{};
  const walkinMin=intOr(src.walkinMinPrice,defaultWholesale.walkinMinPrice);
  const walkinMax=Math.max(walkinMin,intOr(src.walkinMaxPrice,defaultWholesale.walkinMaxPrice));
  return {
   enabled:src.enabled!==false,
   preorderBasePrice:intOr(src.preorderBasePrice,defaultWholesale.preorderBasePrice),
   yellowSurcharge:intOr(src.yellowSurcharge,defaultWholesale.yellowSurcharge),
   walkinMinPrice:walkinMin,
   walkinMaxPrice:walkinMax,
   minPreorderDays:optInt(src.minPreorderDays,365),
   minPreorderQty:optInt(src.minPreorderQty,100000),
   depositPercent:optInt(src.depositPercent,100),
   note:typeof src.note==='string'?src.note.trim().slice(0,1000):defaultWholesale.note
  };
 }
 function normalizeQuickEstimate(v){
  const src=v&&typeof v==='object'?v:{};
  const flowerMin=intOr(src.flowerMinPrice,defaultQuickEstimate.flowerMinPrice);
  const flowerMax=Math.max(flowerMin,intOr(src.flowerMaxPrice,defaultQuickEstimate.flowerMaxPrice));
  const woodMin=intOr(src.woodMinPrice,defaultQuickEstimate.woodMinPrice);
  const woodMax=Math.max(woodMin,intOr(src.woodMaxPrice,defaultQuickEstimate.woodMaxPrice));
  const decorMin=intOr(src.decorComboMinPrice,defaultQuickEstimate.decorComboMinPrice);
  const decorMax=Math.max(decorMin,intOr(src.decorComboMaxPrice,defaultQuickEstimate.decorComboMaxPrice));
  const tiers={};
  for(const key of potTierOrder){
   const d=defaultQuickEstimate.potTiers[key],t=src.potTiers?.[key];
   const min=intOr(t?.min,d.min),max=Math.max(min,intOr(t?.max,d.max));
   tiers[key]={min,max};
  }
  return {
   enabled:src.enabled!==false,
   flowerMinPrice:flowerMin,
   flowerMaxPrice:flowerMax,
   potTiers:tiers,
   woodMinPrice:woodMin,
   woodMaxPrice:woodMax,
   decorComboMinPrice:decorMin,
   decorComboMaxPrice:decorMax,
   note:typeof src.note==='string'?src.note.trim().slice(0,1000):defaultQuickEstimate.note
  };
 }
 function calculateWholesale(input,wholesale){
  const w=normalizeWholesale(wholesale);
  const mode=input?.mode==='walkin'?'walkin':'preorder';
  const regularQty=Math.max(0,Math.floor(Number(input?.regularQty)||0));
  const yellowQty=Math.max(0,Math.floor(Number(input?.yellowQty)||0));
  const totalQty=regularQty+yellowQty;
  const regularUnitPrice=w.preorderBasePrice;
  const yellowUnitPrice=w.preorderBasePrice+w.yellowSurcharge;
  let totalMin=0,totalMax=0;
  if(mode==='preorder'){
   totalMin=regularQty*regularUnitPrice+yellowQty*yellowUnitPrice;
   totalMax=totalMin;
  }else{
   totalMin=totalQty*w.walkinMinPrice;
   totalMax=totalQty*w.walkinMaxPrice;
  }
  const depositPercent=mode==='preorder'?w.depositPercent:null;
  const depositMin=depositPercent!=null&&totalMin>0?Math.round(totalMin*depositPercent/100):null;
  const depositMax=depositPercent!=null&&totalMax>0?Math.round(totalMax*depositPercent/100):null;
  const meetsMinQty=mode!=='preorder'||w.minPreorderQty==null||totalQty>=w.minPreorderQty;
  return {mode,regularQty,yellowQty,totalQty,regularUnitPrice,yellowUnitPrice,walkinMinPrice:w.walkinMinPrice,walkinMaxPrice:w.walkinMaxPrice,totalMin,totalMax,isRange:totalMax>totalMin,depositPercent,depositMin,depositMax,minPreorderDays:mode==='preorder'?w.minPreorderDays:null,minPreorderQty:mode==='preorder'?w.minPreorderQty:null,meetsMinQty};
 }
 function calculateQuickPot(input,quickEstimate){
  const q=normalizeQuickEstimate(quickEstimate);
  const branches=Math.max(0,Math.floor(Number(input?.branches)||0));
  const potTier=potTierOrder.includes(input?.potTier)?input.potTier:null;
  const flowerMin=branches*q.flowerMinPrice,flowerMax=branches*q.flowerMaxPrice;
  const pot=potTier?q.potTiers[potTier]:{min:0,max:0};
  const woodMin=input?.includeWood?q.woodMinPrice:0,woodMax=input?.includeWood?q.woodMaxPrice:0;
  const decorMin=input?.includeDecorCombo?q.decorComboMinPrice:0,decorMax=input?.includeDecorCombo?q.decorComboMaxPrice:0;
  const totalMin=flowerMin+pot.min+woodMin+decorMin;
  const totalMax=flowerMax+pot.max+woodMax+decorMax;
  return {branches,potTier,flowerMin,flowerMax,potMin:pot.min,potMax:pot.max,woodMin,woodMax,decorMin,decorMax,totalMin,totalMax,isRange:totalMax>totalMin};
 }
 function formatMoneyRange(min,max,suffix=' ₫'){
  if(min==null&&max==null)return 'Liên hệ báo giá';
  const a=min??max,b=max??min;
  if(a===b)return Math.round(a).toLocaleString('vi-VN')+suffix;
  return Math.round(a).toLocaleString('vi-VN')+' – '+Math.round(b).toLocaleString('vi-VN')+suffix;
 }
 return {potTiers,potTierOrder,branchPresets,wholesalePresets,defaultWholesale,defaultQuickEstimate,normalizeWholesale,normalizeQuickEstimate,calculateWholesale,calculateQuickPot,formatMoneyRange};
});
