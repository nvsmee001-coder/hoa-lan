'use client';
import {money} from '@/lib/client';
import {potTiers,potTierOrder,type PotTierKey} from '@/lib/types';
import {defaultWholesale,defaultQuickEstimate} from '@/lib/shared/pricing-tables.cjs';

export function PricingTablesEditor({settings,field}:{settings:any;field:(key:string,value:unknown)=>void}){
 const w=settings.wholesale?{...defaultWholesale,...settings.wholesale}:{...defaultWholesale};
 const q=settings.quickEstimate?{...defaultQuickEstimate,...settings.quickEstimate,potTiers:{...defaultQuickEstimate.potTiers,...(settings.quickEstimate.potTiers||{})}}:{...defaultQuickEstimate};
 const setW=(patch:Record<string,unknown>)=>field('wholesale',{...w,...patch});
 const setQ=(patch:Record<string,unknown>)=>field('quickEstimate',{...q,...patch});
 const setTier=(key:PotTierKey,bound:'min'|'max',value:number|string)=>setQ({potTiers:{...q.potTiers,[key]:{...(q.potTiers[key]||defaultQuickEstimate.potTiers[key]),[bound]:value}}});
 const num=(v:string)=>v===''?'':Number(v);
 const optNum=(v:string)=>v===''?null:Number(v);
 const badPair=(a:unknown,b:unknown)=>a!==''&&b!==''&&a!=null&&b!=null&&Number(b)<Number(a);
 const yellowUnit=(Number(w.preorderBasePrice)||0)+(Number(w.yellowSurcharge)||0);
 return <>
  <section className="base-rule-editor pricing-tables-editor">
   <h3>Bảng giá sỉ hoa lan (cành trần)</h3>
   <p>Sửa các ô gốc tại đây thì bảng tra nhanh trên trang sale và mục Đặt hoa sỉ trên trang khách tự cập nhật theo.</p>
   <label className="check-label"><input type="checkbox" name="wholesale_enabled" checked={w.enabled!==false} onChange={e=>setW({enabled:e.target.checked})}/><span>Hiển thị mục Đặt hoa sỉ trên trang khách</span></label>
   <div className="field-grid">
    <label>Sỉ đặt trước — các màu trừ vàng (đ/cành)<input name="wholesale_preorderBasePrice" type="number" min={0} max={1e9} required value={w.preorderBasePrice??''} onChange={e=>setW({preorderBasePrice:num(e.target.value)})}/></label>
    <label>Phụ thu cành vàng khi đặt trước (đ/cành)<input name="wholesale_yellowSurcharge" type="number" min={0} max={1e9} required value={w.yellowSurcharge??''} onChange={e=>setW({yellowSurcharge:num(e.target.value)})}/></label>
   </div>
   <small>Giá cành vàng đặt trước tự tính: <b>{money(yellowUnit)} / cành</b>.</small>
   <div className="field-grid">
    <label>Sỉ tại cửa hàng — giá từ (đ/cành)<input name="wholesale_walkinMinPrice" type="number" min={0} max={1e9} required value={w.walkinMinPrice??''} onChange={e=>setW({walkinMinPrice:num(e.target.value)})}/></label>
    <label>Sỉ tại cửa hàng — giá đến (đ/cành)<input name="wholesale_walkinMaxPrice" type="number" min={0} max={1e9} required value={w.walkinMaxPrice??''} onChange={e=>setW({walkinMaxPrice:num(e.target.value)})}/></label>
   </div>
   {badPair(w.walkinMinPrice,w.walkinMaxPrice)&&<p className="error-message">Giá sỉ tại cửa hàng (đến) phải lớn hơn hoặc bằng giá từ.</p>}
   <div className="field-grid three-cols">
    <label>Đặt trước tối thiểu (ngày)<input name="wholesale_minPreorderDays" type="number" min={0} max={365} placeholder="Bỏ trống nếu linh hoạt" value={w.minPreorderDays??''} onChange={e=>setW({minPreorderDays:optNum(e.target.value)})}/></label>
    <label>Số lượng tối thiểu (cành)<input name="wholesale_minPreorderQty" type="number" min={0} max={100000} placeholder="Bỏ trống nếu linh hoạt" value={w.minPreorderQty??''} onChange={e=>setW({minPreorderQty:optNum(e.target.value)})}/></label>
    <label>Tỷ lệ đặt cọc (% đơn)<input name="wholesale_depositPercent" type="number" min={0} max={100} placeholder="Ví dụ: 30" value={w.depositPercent??''} onChange={e=>setW({depositPercent:optNum(e.target.value)})}/></label>
   </div>
   <label>Ghi chú bảng giá sỉ<textarea name="wholesale_note" rows={2} maxLength={1000} value={w.note??''} onChange={e=>setW({note:e.target.value})}/></label>
  </section>

  <section className="base-rule-editor pricing-tables-editor">
   <h3>Khung ước tính nhanh hoa lên chậu</h3>
   <p>Dùng cho bảng tra nhanh theo số cành (3–50 cành) và 4 phân hạng chậu trên trang sale và trang khách.</p>
   <label className="check-label"><input type="checkbox" name="quickEstimate_enabled" checked={q.enabled!==false} onChange={e=>setQ({enabled:e.target.checked})}/><span>Hiển thị bảng ước tính nhanh trên trang khách</span></label>
   <div className="field-grid">
    <label>Hoa lên chậu — từ (đ/cành)<input name="quickEstimate_flowerMin" type="number" min={0} max={1e9} required value={q.flowerMinPrice??''} onChange={e=>setQ({flowerMinPrice:num(e.target.value)})}/></label>
    <label>Hoa lên chậu — đến (đ/cành)<input name="quickEstimate_flowerMax" type="number" min={0} max={1e9} required value={q.flowerMaxPrice??''} onChange={e=>setQ({flowerMaxPrice:num(e.target.value)})}/></label>
   </div>
   {badPair(q.flowerMinPrice,q.flowerMaxPrice)&&<p className="error-message">Hoa lên chậu: giá đến phải lớn hơn hoặc bằng giá từ.</p>}
   {potTierOrder.map(key=>{const t=q.potTiers[key]||defaultQuickEstimate.potTiers[key];return <div key={key}>
    <div className="field-grid">
     <label>{potTiers[key]} — từ (đ/chậu)<input name={'quickEstimate_tier_'+key+'_min'} type="number" min={0} max={1e9} required value={t.min??''} onChange={e=>setTier(key,'min',num(e.target.value))}/></label>
     <label>{potTiers[key]} — đến (đ/chậu)<input name={'quickEstimate_tier_'+key+'_max'} type="number" min={0} max={1e9} required value={t.max??''} onChange={e=>setTier(key,'max',num(e.target.value))}/></label>
    </div>
    {badPair(t.min,t.max)&&<p className="error-message">{potTiers[key]}: giá đến phải lớn hơn hoặc bằng giá từ.</p>}
   </div>;})}
   <div className="field-grid">
    <label>Khung giá lũa — từ (đ/khúc)<input name="quickEstimate_woodMin" type="number" min={0} max={1e9} required value={q.woodMinPrice??''} onChange={e=>setQ({woodMinPrice:num(e.target.value)})}/></label>
    <label>Khung giá lũa — đến (đ/khúc)<input name="quickEstimate_woodMax" type="number" min={0} max={1e9} required value={q.woodMaxPrice??''} onChange={e=>setQ({woodMaxPrice:num(e.target.value)})}/></label>
   </div>
   {badPair(q.woodMinPrice,q.woodMaxPrice)&&<p className="error-message">Khung giá lũa: giá đến phải lớn hơn hoặc bằng giá từ.</p>}
   <div className="field-grid">
    <label>Combo trang trí — từ (đ)<input name="quickEstimate_decorMin" type="number" min={0} max={1e9} required value={q.decorComboMinPrice??''} onChange={e=>setQ({decorComboMinPrice:num(e.target.value)})}/></label>
    <label>Combo trang trí — đến (đ)<input name="quickEstimate_decorMax" type="number" min={0} max={1e9} required value={q.decorComboMaxPrice??''} onChange={e=>setQ({decorComboMaxPrice:num(e.target.value)})}/></label>
   </div>
   {badPair(q.decorComboMinPrice,q.decorComboMaxPrice)&&<p className="error-message">Combo trang trí: giá đến phải lớn hơn hoặc bằng giá từ.</p>}
   <label>Ghi chú bảng ước tính<textarea name="quickEstimate_note" rows={2} maxLength={1000} value={q.note??''} onChange={e=>setQ({note:e.target.value})}/></label>
  </section>
 </>;
}
