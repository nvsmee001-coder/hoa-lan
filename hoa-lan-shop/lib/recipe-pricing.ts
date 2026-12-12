import {ConfigurationError,priceConfiguration} from './configuration';
import {customerGroups,type Recipe,type Product,type Settings,type PotBaseRule,type Choice,type RecipePriceSummary} from './types';

type Catalog={products:Product[];settings:Settings;baseRules:PotBaseRule[]};
const signature=(items:Choice[])=>JSON.stringify([...items].sort((a,b)=>a.productId.localeCompare(b.productId)));
const stop=(message:string):never=>{throw new ConfigurationError(message);};
export function priceRecipe(items:unknown,recipe:Recipe|undefined,d:Catalog,requirePot=false){
 const current=priceConfiguration(items,d.products,d.settings,d.baseRules,recipe?.laborMode||d.settings.defaultLaborMode,requirePot||!!recipe);
 if(!recipe)return {...current,recipePricing:undefined};
 const baseline=priceConfiguration(recipe.items,d.products,d.settings,d.baseRules,recipe.laborMode,true);
 const policy=recipe.customization;
 if(policy){
  const groupOf=(id:string)=>d.products.find(p=>p.id===id)!.f;
  for(const group of customerGroups){
   if(!policy.allowedGroups.includes(group)&&signature(current.choices.filter(i=>groupOf(i.productId)===group))!==signature(baseline.choices.filter(i=>groupOf(i.productId)===group))){
    const names={chau:'chậu / bình',lan:'hoa lan',go:'gỗ / lũa',decor:'cây lá phụ & decor'};
    stop('Mẫu này giữ nguyên '+names[group]+'. Chọn lại thành phần gốc hoặc chuyển sang tự thiết kế.');
   }
  }
  if(policy.minBranches!=null&&current.branchCount<policy.minBranches)stop('Mẫu này cần ít nhất '+policy.minBranches+' cành hoa.');
  if(policy.maxBranches!=null&&current.branchCount>policy.maxBranches)stop('Mẫu này chỉ nhận tối đa '+policy.maxBranches+' cành hoa.');
 }
 const fixed=recipe.salePrice!=null;
 // Compare both full configurations at today's SAME prices/rules/labor/rounding.
 // Never trust a client-supplied base price, discount, baseline or adjustment.
 const basePrice=fixed?recipe.salePrice!:baseline.total,adjustment=current.total-baseline.total,total=basePrice+adjustment;
 if(policy?.minPrice!=null&&policy.minPrice>basePrice)stop('Giá tối thiểu sau tùy chỉnh không được cao hơn giá mẫu gốc.');
 if(!Number.isSafeInteger(basePrice)||basePrice<0||!Number.isSafeInteger(total)||total<0)stop('Cấu hình này không áp dụng được giá mẫu. Hãy thêm thành phần hoặc chuyển sang tự thiết kế.');
 const modified=signature(current.choices)!==signature(baseline.choices);
 if(modified&&policy?.minPrice!=null&&total<policy.minPrice)stop('Giá sau tùy chỉnh thấp hơn mức tối thiểu của mẫu. Hãy thêm thành phần hoặc chuyển sang tự thiết kế.');
 const recipePricing:RecipePriceSummary|undefined=fixed?{recipeId:recipe.id,name:recipe.name,basePrice,adjustment,modified}:undefined;
 return {...current,total,recipePricing,calculation:{...current.calculation,total,formulaTotal:current.total,
  recipe:{snapshot:recipe,basePrice,baselineFormulaTotal:baseline.total,adjustment,modified,baseline:baseline.calculation}}};
}
