import type {Choice,Product,Recipe,PublicQuote} from './types';
export function recipeVisual(recipe:Recipe|undefined,choices:Choice[],products:Product[]){if(!recipe)return undefined;const signature=(items:Choice[])=>JSON.stringify(items.filter(i=>products.find(p=>p.id===i.productId)?.f!=='base').map(i=>({productId:i.productId,quantity:i.quantity})).sort((a,b)=>a.productId.localeCompare(b.productId)));return {id:recipe.id,name:recipe.name,image:recipe.image||'',modified:signature(choices)!==signature(recipe.items)};}
// Old orders recover only images recorded with their original price snapshot. Never invent historical photos.
export function recoverVisuals(snapshot:Record<string,any>,pricing:Record<string,any>={}){
 const recipe=snapshot.recipe|| (pricing.recipe?.snapshot?{id:pricing.recipe.snapshot.id,name:pricing.recipe.snapshot.name,image:pricing.recipe.snapshot.image||'',modified:!!pricing.recipe.modified}:undefined);
 const products=pricing.products||pricing.componentEstimate?.products||[];
 return {...snapshot,...(recipe?{recipe}:{}),items:(snapshot.items||[]).map((i:any)=>{const product=products.find((p:any)=>p.product?.id===i.productId)?.product;return {...i,...(i.img===undefined&&product?{img:product.img||''}:{})};})};
}
