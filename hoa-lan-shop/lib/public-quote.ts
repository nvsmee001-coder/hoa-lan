import type {PublicQuote} from './types';

// Giữ nguyên giá/đơn vị cũ, chỉ trả các trường khách được xem kể cả snapshot trước migration.
export function publicQuote(snapshot:Record<string,any>):Omit<PublicQuote,'total'>&{total:number|null}{
 const pick=(value:Record<string,any>,keys:string[])=>Object.fromEntries(keys.filter(k=>k in value).map(k=>[k,value[k]]));
 return {...pick(snapshot,['id','total','currency','expiresAt','revision']),items:(snapshot.items||[]).map((i:Record<string,any>)=>pick(i,['productId','name','quantity','unit','img','group','unitPrice','lineTotal','automatic','includedInPot'])),...(snapshot.recipe?{recipe:pick(snapshot.recipe,['id','name','image','modified'])}:{}),...(snapshot.recipePricing?{recipePricing:pick(snapshot.recipePricing,['recipeId','name','basePrice','adjustment','modified'])}:{})} as Omit<PublicQuote,'total'>&{total:number|null};
}
