(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.LanRecipePricing=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const groups=['chau','lan','go','decor'];
 const signature=items=>JSON.stringify([...items].sort((a,b)=>a.productId.localeCompare(b.productId)));
 function applyRecipePrice(current,baseline,recipe,products,stop=message=>{throw new Error(message);}){
  if(!(current.hasMainFlowers??current.branchCount>=1)||!(baseline.hasMainFlowers??baseline.branchCount>=1))stop('Mẫu chậu cần ít nhất một cành hoa chính để áp dụng giá mẫu.');
  const policy=recipe.customization;
  if(policy){
   const groupOf=id=>products.find(p=>p.id===id).f;
   for(const group of groups)if(!policy.allowedGroups.includes(group)&&signature(current.choices.filter(i=>groupOf(i.productId)===group))!==signature(baseline.choices.filter(i=>groupOf(i.productId)===group))){const names={chau:'chậu / bình',lan:'hoa lan',go:'gỗ / lũa',decor:'cây lá phụ & decor'};stop('Mẫu này giữ nguyên '+names[group]+'. Chọn lại thành phần gốc hoặc chuyển sang tự thiết kế.');}
   if((policy.minBranches!=null||policy.maxBranches!=null)&&current.branchCountKnown===false)stop('Mẫu giới hạn số cành cần quy cách hoa có số cành xác định.');
   if(policy.minBranches!=null&&current.branchCount<policy.minBranches)stop('Mẫu này cần ít nhất '+policy.minBranches+' cành hoa.');
   if(policy.maxBranches!=null&&current.branchCount>policy.maxBranches)stop('Mẫu này chỉ nhận tối đa '+policy.maxBranches+' cành hoa.');
  }
  const curMin=current.totalMin??current.total,curMax=current.totalMax??current.total;
  const baseTotalMin=baseline.totalMin??baseline.total,baseTotalMax=baseline.totalMax??baseline.total;
  const fixed=recipe.salePrice!=null,basePrice=fixed?recipe.salePrice:baseTotalMin,basePriceMax=fixed?recipe.salePrice:baseTotalMax;
  const modified=signature(current.choices)!==signature(baseline.choices);
  const adjustment=modified?curMin-baseTotalMin:0,adjustmentMax=modified?curMax-baseTotalMax:0;
  const total=basePrice+adjustment,totalMax=basePriceMax+adjustmentMax;
  if(policy?.minPrice!=null&&policy.minPrice>basePrice)stop('Giá tối thiểu sau tùy chỉnh không được cao hơn giá mẫu gốc.');
  if(!Number.isSafeInteger(basePrice)||basePrice<0||!Number.isSafeInteger(total)||total<0||!Number.isSafeInteger(totalMax)||totalMax<total)stop('Cấu hình này không áp dụng được giá mẫu. Hãy thêm thành phần hoặc chuyển sang tự thiết kế.');
  if(modified&&policy?.minPrice!=null&&total<policy.minPrice)stop('Giá sau tùy chỉnh thấp hơn mức tối thiểu của mẫu. Hãy thêm thành phần hoặc chuyển sang tự thiết kế.');
  const hasQuoteOnly=fixed&&!modified?false:!!current.hasQuoteOnly;
  return {...current,total,totalMin:total,totalMax,isRange:totalMax>total,hasQuoteOnly,recipePricing:fixed?{recipeId:recipe.id,name:recipe.name,basePrice,adjustment,adjustmentMax,modified}:undefined,
   calculation:{...current.calculation,total,totalMin:total,totalMax,formulaTotal:curMin,formulaTotalMax:curMax,recipe:{snapshot:recipe,basePrice,baselineFormulaTotal:baseTotalMin,baselineFormulaTotalMax:baseTotalMax,adjustment,adjustmentMax,modified,baseline:baseline.calculation}}};
 }
 return {applyRecipePrice};
});
