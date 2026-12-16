'use client';
import {money,moneyRange} from '@/lib/client';
import {priceConfiguration} from '@/lib/configuration';
import {customerGroups,groupNames,type Recipe,type Product,type Settings,type PotBaseRule} from '@/lib/types';

export function RecipePriceEditor({recipe,data,field}:{recipe:Recipe;data:{products:Product[];settings:Settings;baseRules:PotBaseRule[]};field:(key:string,value:unknown)=>void}){
 let computed:{total:number;totalMin:number;totalMax:number;hasQuoteOnly:boolean}|null=null;
 try{const r=priceConfiguration(recipe.items,data.products,data.settings,data.baseRules,recipe.laborMode,true);computed={total:r.total,totalMin:r.totalMin,totalMax:r.totalMax,hasQuoteOnly:r.hasQuoteOnly};}catch{}
 const policy=recipe.customization||{allowedGroups:[...customerGroups],minBranches:null,maxBranches:null,minPrice:null};
 const update=(key:string,value:unknown)=>field('customization',{...policy,[key]:value});
 const optional=(name:'minBranches'|'maxBranches'|'minPrice',label:string,max:number)=><label>{label}<input name={name} type="number" min={0} max={max} step={1} value={policy[name]??''} placeholder="Không giới hạn" onChange={e=>update(name,e.target.value===''?null:Number(e.target.value))}/></label>;
 const computedText=computed==null?'Chọn đủ thành phần':moneyRange(computed.totalMin,computed.totalMax)+(computed.hasQuoteOnly?' + báo giá riêng':'');
 return <section className="recipe-price-editor base-rule-editor"><h3>Giá bán của mẫu</h3>
  <label>Giá bán trọn mẫu (đ)<input name="salePrice" type="number" min={0} max={1e9} step={1} value={recipe.salePrice??''} placeholder="Để trống: tính theo thành phần" onChange={e=>field('salePrice',e.target.value===''?null:Number(e.target.value))}/></label>
  <div className="recipe-price-comparison"><div><span>Giá tính theo thành phần & công</span><strong>{computedText}</strong></div><div><span>Giá khách đặt nguyên mẫu</span><strong>{recipe.salePrice!=null?money(recipe.salePrice):computed==null?'—':computedText}</strong></div>{computed!=null&&recipe.salePrice!=null&&<div><span>Chênh lệch giá mẫu{computed.totalMax>computed.totalMin?' (so với mức từ)':''}</span><strong>{recipe.salePrice-computed.total>0?'+':''}{money(recipe.salePrice-computed.total)}</strong></div>}</div>
  <p>Khách tùy chỉnh: lấy giá mẫu cộng / trừ chênh lệch của toàn bộ cấu hình, gồm công và đế. Đổi ngang giá giữ nguyên giá mẫu. Giá mẫu không tự đổi khi bảng giá thành phần thay đổi.</p>
  <details className="recipe-customization"><summary>Phạm vi khách được tùy chỉnh</summary><p>Bỏ chọn để giữ nguyên cả nhóm. Giới hạn số cành và giá chỉ áp dụng cho mẫu này; không ảnh hưởng phần tự thiết kế.</p>
   <div className="customization-groups">{customerGroups.map(group=><label className="check-label" key={group}><input name={'customize_'+group} type="checkbox" checked={policy.allowedGroups.includes(group)} onChange={e=>update('allowedGroups',e.target.checked?[...policy.allowedGroups,group]:policy.allowedGroups.filter(g=>g!==group))}/><span>{groupNames[group]}</span></label>)}</div>
   <div className="field-grid">{optional('minBranches','Số cành tối thiểu',10000)}{optional('maxBranches','Số cành tối đa',10000)}</div>{optional('minPrice','Giá tối thiểu sau tùy chỉnh (đ)',1e9)}
   <small>Để trống nếu không giới hạn. Nên đặt giới hạn khi mẫu có ưu đãi lớn, tránh giảm quá nhiều thành phần mà vẫn giữ nguyên khoản ưu đãi.</small>
  </details>
 </section>;
}
