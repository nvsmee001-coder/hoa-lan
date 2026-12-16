import {money,moneyRange} from '@/lib/client';
import type {PublicQuote} from '@/lib/types';
export function RecipePriceBreakdown({quote}:{quote:Pick<PublicQuote,'recipePricing'>}){
 const p=quote.recipePricing;if(!p)return null;
 const adjMax=p.adjustmentMax??p.adjustment;
 const adjText=p.adjustment===adjMax?(p.adjustment>0?'+':'')+money(p.adjustment):(p.adjustment>0?'+':'')+moneyRange(p.adjustment,adjMax);
 return <div className="recipe-price-breakdown" data-recipe-pricing><div><span>Giá mẫu</span><strong>{money(p.basePrice)}</strong></div><div><span>Thay đổi của bạn</span><strong>{adjText}</strong></div><small>{p.modified?'Giữ giá mẫu, chỉ cộng / trừ phần thay đổi.':'Đang áp dụng giá trọn mẫu.'}</small></div>;
}
