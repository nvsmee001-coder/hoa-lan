'use client';
import {unitOptions} from '@/lib/shared/product-selling.cjs';
export function SellingUnitField({product,field}:{product:any;field:(key:string,value:unknown)=>void}){const locked=['chau','base'].includes(product.f);return <label>Đơn vị bán<input name="unit" list="selling-units" maxLength={30} readOnly={locked} value={product.unit||''} onChange={e=>{field('unit',e.target.value);field('quantityStep',e.target.value.trim().toLowerCase()==='kg'?0.1:1);if(product.f==='lan'){field('branchesPerUnit',null);field('packageLabor',false);}}}/><datalist id="selling-units">{unitOptions.map(unit=><option key={unit} value={unit}/>)}</datalist></label>;}
export function ProductSellingEditor({product:p,field}:{product:any;field:(key:string,value:unknown)=>void}){
 const mode=p.pricingMode||'cost',fixed=mode==='fixed',ranged=mode==='range',quote=mode==='quote';
 const numeric=(key:string,label:string,min=0,step:number|string=1)=><label>{label}<input type="number" name={key} min={min} max={key==='quantityStep'?10000:1e9} step={step} value={p[key]??''} onChange={e=>field(key,e.target.value===''?null:Number(e.target.value))}/></label>;
 const badRange=ranged&&p.salePriceMin!=null&&p.salePriceMax!=null&&p.salePriceMax<p.salePriceMin;
 return <section className="base-rule-editor selling-settings"><h3>Quy cách bán & cách tính giá</h3>
  <label>Cách tính giá<select name="pricingMode" value={mode} onChange={e=>field('pricingMode',e.target.value)}>
   <option value="cost">Giá vốn cộng tỷ lệ chung</option>
   <option value="fixed">Giá bán cố định (1 mức giá)</option>
   <option value="range">Khung giá bán (từ – đến)</option>
   <option value="quote">Liên hệ báo giá (chưa có giá cố định)</option>
  </select></label>
  {mode==='cost'&&numeric('price','Giá vốn / '+(p.unit||'đơn vị')+' (đ)')}
  {fixed&&<>{numeric('salePrice','Giá bán cố định / '+(p.unit||'đơn vị')+' (đ)')}{numeric('price','Giá vốn / '+(p.unit||'đơn vị')+' (tùy chọn, để theo dõi lãi)')}</>}
  {ranged&&<><div className="field-grid">{numeric('salePriceMin','Giá bán từ / '+(p.unit||'đơn vị')+' (đ)')}{numeric('salePriceMax','Giá bán đến / '+(p.unit||'đơn vị')+' (đ)')}</div>{badRange&&<p className="error-message">Giá bán đến phải lớn hơn hoặc bằng giá bán từ.</p>}{numeric('price','Giá vốn / '+(p.unit||'đơn vị')+' (tùy chọn, để theo dõi lãi)')}</>}
  {quote&&<p>Hạng mục này vẫn hiện công khai trên trang khách với nhãn <b>Liên hệ báo giá</b> (phù hợp lũa theo khúc thực tế hoặc decor không gian). Khách chọn vào sẽ gửi yêu cầu để cửa hàng tư vấn và báo giá.</p>}
  {!['chau','base'].includes(p.f)&&numeric('quantityStep','Bước số lượng (vd: 1 cành, 1 khúc, 0,1 kg)',0.000001,'any')}
  <p>Mỗi quy cách bán có một mục riêng. Giá cố định và khung giá không cộng thêm tỷ lệ chung lần nữa, nhưng vẫn áp dụng bước làm tròn tổng chậu nếu có.</p>
  {p.f==='lan'&&<>
   <label className="check-label"><input name="includesLabor" type="checkbox" checked={!!p.includesLabor} onChange={e=>field('includesLabor',e.target.checked)}/><span>Giá bán đã bao gồm công cắm (không cộng thêm tiền công cắm)</span></label>
   {!p.includesLabor&&<><label className="check-label"><input name="packageLabor" type="checkbox" checked={!!p.packageLabor} onChange={e=>field('packageLabor',e.target.checked)}/><span>Chọn hoa này thì dùng công cắm trọn gói</span></label>{!p.packageLabor&&numeric('branchesPerUnit','Số cành trong một đơn vị bán (cành để trống = 1)',1)}<small>Nếu nhập giá hoa lên chậu trọn đơn giá cành (vd 280.000 – 350.000 đ/cành), bật “Giá bán đã bao gồm công cắm” để tránh tính công hai lần.</small></>}
  </>}
  {(fixed||ranged)&&p.price==null&&<small>Chưa nhập giá vốn: vẫn bán được bình thường; báo giá nội bộ sẽ ghi chưa đủ dữ liệu để tính lãi.</small>}
 </section>;
}
