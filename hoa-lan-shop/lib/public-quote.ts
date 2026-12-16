import type {PublicQuote} from './types';

// Giữ nguyên giá/đơn vị cũ, chỉ trả các trường khách được xem kể cả snapshot trước migration.
export function publicQuote(snapshot:Record<string,any>):Omit<PublicQuote,'total'>&{total:number|null}{
 const pick=(value:Record<string,any>,keys:string[])=>Object.fromEntries(keys.filter(k=>k in value).map(k=>[k,value[k]]));
 return {...pick(snapshot,['id','total','totalMin','totalMax','hasQuoteOnly','orderType','currency','expiresAt','revision']),items:(snapshot.items||[]).map((i:Record<string,any>)=>pick(i,['productId','name','quantity','unit','img','group','unitPrice','unitPriceMin','unitPriceMax','lineTotal','lineTotalMin','lineTotalMax','quoteOnly','automatic','includedInPot'])),...(snapshot.wholesale?{wholesale:pick(snapshot.wholesale,['mode','regularQty','yellowQty','totalQty','regularUnitPrice','yellowUnitPrice','walkinMinPrice','walkinMaxPrice','depositPercent','depositMin','depositMax','minPreorderDays','minPreorderQty'])}:{}),...(snapshot.recipe?{recipe:pick(snapshot.recipe,['id','name','image','modified'])}:{}),...(snapshot.recipePricing?{recipePricing:pick(snapshot.recipePricing,['recipeId','name','basePrice','adjustment','adjustmentMax','modified'])}:{})} as Omit<PublicQuote,'total'>&{total:number|null};
}
