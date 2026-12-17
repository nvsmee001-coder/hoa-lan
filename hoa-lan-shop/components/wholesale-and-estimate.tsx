'use client';
import {useRef,useState} from 'react';
import {ChevronLeft,Calculator,Layers,LoaderCircle,Check,AlertCircle} from 'lucide-react';
import {api,money,moneyRange,requestId} from '@/lib/client';
import {contactMethods,paymentMethods,potTiers,potTierOrder,type Catalog,type PotTierKey} from '@/lib/types';
import {phonePattern} from '@/lib/contact-validation';
import {branchPresets,wholesalePresets,calculateWholesale,calculateQuickPot} from '@/lib/shared/pricing-tables.cjs';
import {ContactActions} from './contact-actions';

const today=(offsetDays=0)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()+offsetDays*86400000));

export function WholesaleOrderView({catalog,onBack}:{catalog:Catalog;onBack:()=>void}){
 const w=catalog.shop.wholesale;
 const initialQty=w.minPreorderQty&&w.minPreorderQty>0?w.minPreorderQty:20;
 const [mode,setMode]=useState<'preorder'|'walkin'>('preorder');
 const [regularInput,setRegularInput]=useState<string>(String(initialQty));
 const [yellowInput,setYellowInput]=useState<string>('0');
 const [contactMethod,setContactMethod]=useState('phone');
 const [deliveryLater,setDeliveryLater]=useState(true);
 const [sending,setSending]=useState(false);
 const [error,setError]=useState('');
 const key=useRef(requestId());
 const regularQty=Math.max(0,Math.floor(Number(regularInput)||0));
 const yellowQty=Math.max(0,Math.floor(Number(yellowInput)||0));
 const calc=calculateWholesale({mode,regularQty,yellowQty},w);
 const yellowUnit=w.preorderBasePrice+w.yellowSurcharge;
 const minDate=mode==='preorder'&&w.minPreorderDays?today(w.minPreorderDays):today(0);
 const allowedPayments=catalog.shop.paymentMethods||['discuss','bank_transfer','cash_on_delivery'];

 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(sending||calc.totalQty<1||!calc.meetsMinQty)return;
  setSending(true);setError('');
  const form=Object.fromEntries(new FormData(e.currentTarget).entries());
  try{
   const result=await api<{token:string}>('wholesale-orders','POST',{...form,mode,regularQty,yellowQty,deliveryLater,idempotencyKey:key.current});
   window.location.assign('/yeu-cau/'+result.token);
  }catch(err){setError((err as Error).message);}finally{setSending(false);}
 }

 return <section className="pricing-page wholesale-page">
  <button type="button" className="text-button detail-back" onClick={onBack}><ChevronLeft size={16}/>Quay lại trang chính</button>
  <div className="page-heading">
   <div>
    <span className="page-kicker">BẢNG GIÁ SỈ HOA LAN</span>
    <h1>Đặt hoa lan sỉ theo cành</h1>
    <p>Chọn hình thức đặt trước hoặc lấy ngay tại cửa hàng. Không bắt buộc chọn chậu.</p>
   </div>
  </div>

  <div className="wholesale-cards">
   <article className={'pricing-tier-card'+(mode==='preorder'?' active':'')} onClick={()=>setMode('preorder')}>
    <div className="tier-head"><strong>Sỉ đặt trước</strong><span>Giá cố định</span></div>
    <dl className="tier-lines">
     <div><dt>Các màu (trừ vàng)</dt><dd>{money(w.preorderBasePrice)} / cành</dd></div>
     <div><dt>Cành vàng {w.yellowSurcharge>0?'(đã cộng phụ thu '+money(w.yellowSurcharge)+')':''}</dt><dd>{money(yellowUnit)} / cành</dd></div>
    </dl>
    {(w.minPreorderDays!=null||w.minPreorderQty!=null||w.depositPercent!=null)&&<div className="tier-conditions">
     {w.minPreorderDays!=null&&<span>Đặt trước tối thiểu {w.minPreorderDays} ngày</span>}
     {w.minPreorderQty!=null&&<span>Tối thiểu {w.minPreorderQty} cành</span>}
     {w.depositPercent!=null&&<span>Đặt cọc {w.depositPercent}% giá trị đơn</span>}
    </div>}
   </article>
   <article className={'pricing-tier-card'+(mode==='walkin'?' active':'')} onClick={()=>setMode('walkin')}>
    <div className="tier-head"><strong>Sỉ tại cửa hàng</strong><span>Mua ngay, không đặt trước</span></div>
    <dl className="tier-lines">
     <div><dt>Tất cả các màu</dt><dd>{moneyRange(w.walkinMinPrice,w.walkinMaxPrice)} / cành</dd></div>
    </dl>
    <p className="tier-note">Xem hoa trực tiếp và chốt theo lô hàng hiện có tại cửa hàng.</p>
   </article>
  </div>
  {w.note&&<p className="pricing-table-note">{w.note}</p>}

  <div className="pricing-table-wrap">
   <h2>Tra nhanh tiền hàng theo số lượng</h2>
   <div className="table-scroll">
    <table className="pricing-matrix">
     <thead><tr><th>Số cành</th><th>Đặt trước · các màu</th><th>Đặt trước · cành vàng</th><th>Tại cửa hàng</th></tr></thead>
     <tbody>{wholesalePresets.map(qty=>{
      const pre=qty*w.preorderBasePrice,yel=qty*yellowUnit,wMin=qty*w.walkinMinPrice,wMax=qty*w.walkinMaxPrice;
      const active=calc.totalQty===qty;
      return <tr key={qty} className={active?'active':''} onClick={()=>{setRegularInput(String(qty));setYellowInput('0');}}>
       <td><b>{qty.toLocaleString('vi-VN')} cành</b></td>
       <td>{money(pre)}</td>
       <td>{money(yel)}</td>
       <td>{moneyRange(wMin,wMax)}</td>
      </tr>;
     })}</tbody>
    </table>
   </div>
   <small>Nhấn vào một mốc số lượng để điền nhanh vào biểu mẫu bên dưới.</small>
  </div>

  <div className="wholesale-layout">
   <form id="wholesale-submit-form" className="checkout-form wholesale-form" onSubmit={submit}>
    <h2>Gửi yêu cầu đặt sỉ</h2>
    <div className="mode-toggle" role="radiogroup" aria-label="Hình thức mua sỉ">
     <button type="button" className={mode==='preorder'?'active':''} aria-pressed={mode==='preorder'} onClick={()=>setMode('preorder')}>Sỉ đặt trước</button>
     <button type="button" className={mode==='walkin'?'active':''} aria-pressed={mode==='walkin'} onClick={()=>setMode('walkin')}>Sỉ tại cửa hàng</button>
    </div>
    <div className="preset-row" aria-label="Chọn nhanh số cành">
     {wholesalePresets.map(qty=><button key={qty} type="button" className={regularQty===qty&&yellowQty===0?'active':''} onClick={()=>{setRegularInput(String(qty));setYellowInput('0');}}>{qty} cành</button>)}
    </div>
    <div className="field-grid">
     <label>Số cành các màu (trừ vàng)<input type="number" min={0} max={100000} step={1} value={regularInput} onChange={e=>setRegularInput(e.target.value)} onBlur={()=>setRegularInput(String(regularQty))}/></label>
     <label>Số cành vàng<input type="number" min={0} max={100000} step={1} value={yellowInput} onChange={e=>setYellowInput(e.target.value)} onBlur={()=>setYellowInput(String(yellowQty))}/></label>
    </div>
    {!calc.meetsMinQty&&<p className="error-message" role="alert"><AlertCircle size={15}/> Đơn sỉ đặt trước yêu cầu tối thiểu {w.minPreorderQty} cành (hiện chọn {calc.totalQty} cành).</p>}

    <div className="field-grid">
     <label>Tên người đặt<input name="name" required maxLength={150} placeholder="Họ và tên hoặc tên shop"/></label>
     <label>Số điện thoại<input name="phone" type="tel" required pattern={phonePattern} maxLength={30} placeholder="Số để cửa hàng liên hệ"/></label>
    </div>
    <div className="field-grid">
     <label>Cách liên hệ ưu tiên<select name="contactMethod" value={contactMethod} onChange={e=>setContactMethod(e.target.value)}>{Object.entries(contactMethods).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label>
     <label>Email <span className="optional">{contactMethod==='email'?'(bắt buộc)':'(tùy chọn)'}</span><input name="email" type="email" required={contactMethod==='email'} maxLength={254}/></label>
    </div>
    <label>Phương thức thanh toán mong muốn<select name="paymentMethod" defaultValue={allowedPayments[0]||'discuss'}>{allowedPayments.map(k=><option key={k} value={k}>{paymentMethods[k]}</option>)}</select></label>
    <label className="check-label delivery-later"><input type="checkbox" checked={deliveryLater} onChange={e=>setDeliveryLater(e.target.checked)}/><span>Trao đổi ngày lấy / địa chỉ giao hàng sau</span></label>
    {!deliveryLater&&<>
     <div className="field-grid">
      <label>Tên người nhận<input name="recipient" required={!deliveryLater} maxLength={150}/></label>
      <label>Ngày cần hàng{mode==='preorder'&&w.minPreorderDays?<span className="optional"> (tối thiểu sau {w.minPreorderDays} ngày)</span>:null}<input name="date" type="date" min={minDate} required={!deliveryLater}/></label>
     </div>
     <label>Địa chỉ giao / nơi nhận<input name="address" required={!deliveryLater} maxLength={500}/></label>
    </>}
    <label>Ghi chú màu sắc, quy cách <span className="optional">(tùy chọn)</span><textarea name="note" rows={2} maxLength={2000} placeholder="Ví dụ: 30 cành trắng, 20 cành tím, 10 cành vàng…"/></label>
    <label className="consent"><input type="checkbox" required/><span>Tôi đồng ý để cửa hàng liên hệ xác nhận số lượng, màu hoa, đặt cọc và thời gian giao.</span></label>
    {error&&<p className="error-message" role="alert">{error}</p>}
    <button className="button primary full" disabled={sending||calc.totalQty<1||!calc.meetsMinQty}>{sending?<><LoaderCircle className="spin" size={16}/>Đang gửi…</>:'Gửi yêu cầu đặt sỉ'}</button>
   </form>

   <aside className="summary wholesale-summary">
    <div className="summary-heading"><Layers size={20}/><h2>Tóm tắt đơn sỉ</h2></div>
    <dl className="estimate-breakdown">
     <div><dt>Hình thức</dt><dd>{mode==='preorder'?'Sỉ đặt trước':'Sỉ tại cửa hàng'}</dd></div>
     <div><dt>Tổng số cành</dt><dd><b>{calc.totalQty.toLocaleString('vi-VN')} cành</b></dd></div>
     {regularQty>0&&<div><dt>Các màu ({regularQty} cành)</dt><dd>{mode==='preorder'?money(regularQty*w.preorderBasePrice):moneyRange(regularQty*w.walkinMinPrice,regularQty*w.walkinMaxPrice)}</dd></div>}
     {yellowQty>0&&<div><dt>Cành vàng ({yellowQty} cành)</dt><dd>{mode==='preorder'?money(yellowQty*yellowUnit):moneyRange(yellowQty*w.walkinMinPrice,yellowQty*w.walkinMaxPrice)}</dd></div>}
     {calc.depositMin!=null&&<div><dt>Đặt cọc dự kiến ({calc.depositPercent}%)</dt><dd>{moneyRange(calc.depositMin,calc.depositMax)}</dd></div>}
    </dl>
    <div className="summary-total">
     <span>Tiền hàng dự kiến</span>
     <strong>{calc.totalQty>0?moneyRange(calc.totalMin,calc.totalMax):money(0)}</strong>
     <small>Chưa gồm chậu, trang trí và phí vận chuyển.</small>
    </div>
    <p className="summary-foot"><Check size={14}/>Chưa phát sinh thanh toán. Cửa hàng liên hệ xác nhận trước khi chốt đơn.</p>
    <ContactActions shop={catalog.shop} compact/>
   </aside>
  </div>
  <div className="mobile-sticky-bar">
   <div className="mobile-sticky-info">
    <small>{mode==='preorder'?'Sỉ đặt trước':'Sỉ tại cửa hàng'} · {calc.totalQty} cành</small>
    <strong>{calc.totalQty>0?moneyRange(calc.totalMin,calc.totalMax):money(0)}</strong>
   </div>
   <button type="button" className="button primary" onClick={()=>document.querySelector('#wholesale-submit-form')?.scrollIntoView({behavior:'smooth',block:'start'})}>Gửi đơn sỉ</button>
  </div>
 </section>;
}

export function QuickEstimatorView({catalog,onBack,onGoBuilder,onConsult}:{catalog:Catalog;onBack:()=>void;onGoBuilder:(budget:string)=>void;onConsult:(prefill:{budget:string;notes:string})=>void}){
 const q=catalog.shop.quickEstimate;
 const [branchInput,setBranchInput]=useState<string>('7');
 const [potTier,setPotTier]=useState<PotTierKey>('medium');
 const [includeWood,setIncludeWood]=useState(false);
 const [includeDecorCombo,setIncludeDecorCombo]=useState(false);
 const branches=Math.max(1,Math.min(1000,Math.floor(Number(branchInput)||1)));
 const est=calculateQuickPot({branches,potTier,includeWood,includeDecorCombo},q);
 const consultPrefill=()=>({budget:String(est.totalMax),notes:`Ước tính nhanh: ${branches} cành hoa lên chậu + ${potTiers[potTier]}${includeWood?' + Lũa (1 khúc)':''}${includeDecorCombo?' + Combo trang trí':''} (dự kiến ${moneyRange(est.totalMin,est.totalMax)}).`});

 return <section className="pricing-page estimate-page">
  <button type="button" className="text-button detail-back" onClick={onBack}><ChevronLeft size={16}/>Quay lại trang chính</button>
  <div className="page-heading">
   <div>
    <span className="page-kicker">ƯỚC TÍNH NHANH GIÁ LÊN CHẬU</span>
    <h1>Xem nhanh khoảng giá theo số cành & cỡ chậu</h1>
    <p>Hoa lên chậu {moneyRange(q.flowerMinPrice,q.flowerMaxPrice)} / cành + giá khung chậu tương ứng.</p>
   </div>
  </div>

  <div className="estimate-layout">
   <div className="estimate-controls">
    <div className="estimate-block">
     <h2>1. Chọn số cành hoa</h2>
     <div className="preset-row">{branchPresets.map(n=><button key={n} type="button" className={branches===n?'active':''} onClick={()=>setBranchInput(String(n))}>{n} cành</button>)}</div>
     <label className="inline-number">Hoặc nhập số cành khác<input type="number" min={1} max={1000} step={1} value={branchInput} onChange={e=>setBranchInput(e.target.value)} onBlur={()=>setBranchInput(String(branches))}/></label>
    </div>

    <div className="estimate-block">
     <h2>2. Chọn cỡ chậu</h2>
     <div className="pot-tier-grid">{potTierOrder.map(key=><button key={key} type="button" className={'pot-tier-card'+(potTier===key?' active':'')} onClick={()=>setPotTier(key)}><strong>{potTiers[key]}</strong><span>{moneyRange(q.potTiers[key].min,q.potTiers[key].max)}</span></button>)}</div>
    </div>

    <div className="estimate-block">
     <h2>3. Tùy chọn thêm</h2>
     <label className="check-label"><input type="checkbox" checked={includeWood} onChange={e=>setIncludeWood(e.target.checked)}/><span>Thêm gỗ / lũa ({moneyRange(q.woodMinPrice,q.woodMaxPrice)} / khúc — báo theo khúc thực tế)</span></label>
     <label className="check-label"><input type="checkbox" checked={includeDecorCombo} onChange={e=>setIncludeDecorCombo(e.target.checked)}/><span>Thêm combo trang trí ({moneyRange(q.decorComboMinPrice,q.decorComboMaxPrice)})</span></label>
    </div>
   </div>

   <aside className="summary estimate-summary">
    <div className="summary-heading"><Calculator size={20}/><h2>Khoảng giá ước tính</h2></div>
    <dl className="estimate-breakdown">
     <div><dt>Hoa lên chậu ({branches} cành)</dt><dd>{moneyRange(est.flowerMin,est.flowerMax)}</dd></div>
     <div><dt>{potTiers[potTier]}</dt><dd>{moneyRange(est.potMin,est.potMax)}</dd></div>
     {includeWood&&<div><dt>Lũa (1 khúc)</dt><dd>{moneyRange(est.woodMin,est.woodMax)}</dd></div>}
     {includeDecorCombo&&<div><dt>Combo trang trí</dt><dd>{moneyRange(est.decorMin,est.decorMax)}</dd></div>}
    </dl>
    <div className="summary-total">
     <span>Tổng dự kiến</span>
     <strong>{moneyRange(est.totalMin,est.totalMax)}</strong>
     <small>{q.note||'Giá ước tính, chưa gồm phí vận chuyển.'}</small>
    </div>
    <div className="estimate-actions">
     <button type="button" className="button primary full" onClick={()=>onGoBuilder(String(est.totalMax))}>Chọn hoa & chậu chi tiết</button>
     <button type="button" className="button secondary full" onClick={()=>onConsult(consultPrefill())}>Nhờ cửa hàng tư vấn mức giá này</button>
    </div>
    <ContactActions shop={catalog.shop} compact onConsult={()=>onConsult(consultPrefill())}/>
   </aside>
  </div>

  <div className="pricing-table-wrap">
   <h2>Bảng tra nhanh chậu hoàn chỉnh (Số cành × Cỡ chậu)</h2>
   <div className="table-scroll">
    <table className="pricing-matrix">
     <thead><tr><th>Số cành</th><th>Tiền hoa</th>{potTierOrder.map(k=><th key={k}>+ {potTiers[k]}</th>)}</tr></thead>
     <tbody>{branchPresets.map(n=>{
      const fMin=n*q.flowerMinPrice,fMax=n*q.flowerMaxPrice;
      return <tr key={n} className={branches===n?'active':''} onClick={()=>setBranchInput(String(n))}>
       <td><b>{n} cành</b></td>
       <td>{moneyRange(fMin,fMax)}</td>
       {potTierOrder.map(k=><td key={k}>{moneyRange(fMin+q.potTiers[k].min,fMax+q.potTiers[k].max)}</td>)}
      </tr>;
     })}</tbody>
    </table>
   </div>
   <small>Bảng chưa bao gồm lũa, phụ kiện decor nâng cao và phí vận chuyển. Nhấn vào hàng bất kỳ để chọn nhanh số cành.</small>
  </div>
  <div className="mobile-sticky-bar">
   <div className="mobile-sticky-info">
    <small>{branches} cành · {potTiers[potTier]}</small>
    <strong>{moneyRange(est.totalMin,est.totalMax)}</strong>
   </div>
   <div className="mobile-sticky-actions">
    <button type="button" className="button secondary" onClick={()=>onConsult(consultPrefill())}>Tư vấn</button>
    <button type="button" className="button primary" onClick={()=>onGoBuilder(String(est.totalMax))}>Chọn chi tiết</button>
   </div>
  </div>
 </section>;
}
