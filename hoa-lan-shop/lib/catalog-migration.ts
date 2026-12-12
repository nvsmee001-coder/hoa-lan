import type {Product,Recipe,Settings} from './types';

// Không suy diễn giá/cành từ giá/cây và không suy diễn số cành của mẫu cũ.
export function migrateProduct(p:Record<string,any>):Product{
 if(typeof p.priceConfirmed==='boolean')return p as Product;
 const next={...p,priceConfirmed:p.f!=='lan'};
 if(p.f==='lan')Object.assign(next,{unit:'cành',priceConfirmed:false,legacyPricing:{unit:p.unit,price:p.price,name:p.name}});
 if(p.f==='tt')Object.assign(next,{active:false});
 return next as Product;
}
export function migrateSettings(s:Record<string,any>):Settings{
 return {shopName:s.shopName||'Hoa Lan',tagline:s.tagline||'',phone:s.phone||'',markup:s.markup??30,laborPerBranch:s.laborPerBranch??s.laborPerPlant??0,laborPackage:s.laborPackage??0,defaultLaborMode:s.defaultLaborMode||'canh',laborConfirmed:s.laborConfirmed===true,round:s.round??10000,quoteMinutes:s.quoteMinutes??30,revision:s.revision??1};
}
export function migrateRecipe(r:Record<string,any>,products:Product[]):Recipe{
 if(typeof r.reviewed==='boolean')return r as Recipe;
 return {subtitle:'',occasion:'',space:'',colors:'',image:'',published:false,featured:false,...r,reviewed:false,legacyItems:r.items,items:(r.items||[]).filter((i:{productId:string})=>!['tt','base'].includes(products.find(p=>p.id===i.productId)?.f||''))} as Recipe;
}
