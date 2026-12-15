'use client';
import {useEffect,useState,useRef} from 'react';
import {Check,CheckCircle2,ArrowRight,UserRound,Flower2,ListChecks} from 'lucide-react';
import {phonePattern} from '@/lib/contact-validation';
import {api,money} from '@/lib/client';
import {AdminRequestBrief} from './admin-request-brief';
import {RecipePriceBreakdown} from './recipe-price-summary';
import {OrderVisuals} from './order-visuals';
import {statusNames,orderTransitions,paymentMethods,paymentStatuses,contactMethods,type Status} from '@/lib/types';
import './admin-order-tabs.css';
type DetailTab='customer'|'products'|'progress';
export function AdminOrderFields({order,savedStatus,field,onTransition,onCompleted,catalog}:{order:any;savedStatus:Status;field:(key:string,value:any)=>void;onTransition:(status:Status)=>void;onCompleted:()=>void;catalog?:any}){
 const [finishing,setFinishing]=useState(false),[active,setActive]=useState<DetailTab>('customer'),[events,setEvents]=useState<any[]>([]),[eventError,setEventError]=useState(''),[reload,setReload]=useState(0);
 useEffect(()=>{setFinishing(false);},[order.id,savedStatus]);
 useEffect(()=>{setActive('customer');},[order.id]);
 useEffect(()=>{let alive=true;setEvents([]);setEventError('');api('admin/orders/'+order.id).then(data=>{if(alive)setEvents(data.events||[]);}).catch(e=>{if(alive)setEventError(e.message);});return()=>{alive=false;};},[order.id,order.updated_at,reload]);
 const pendingInvalid=useRef(false);
 const customer=(key:string,value:string)=>field('customer',{...order.customer,[key]:value});
 const c=order.customer,allowed=orderTransitions[savedStatus],optionalDelivery=!['confirmed','preparing','delivering','completed'].includes(order.status)&&(order.request_kind==='consultation'||c.deliveryLater===true);
 const contactField=(key:string,label:string,type='text',required=false)=><label key={key}>{label}<input name={'customer.'+key} type={type} pattern={type==='tel'?phonePattern:undefined} value={c[key]||''} required={required||(key==='email'&&c.contactMethod==='email')} maxLength={key==='email'?254:key==='address'?500:key==='note'?2000:150} onChange={e=>customer(key,e.target.value)}/></label>;
 const tabs=[{key:'customer' as const,label:'Thông tin khách',Icon:UserRound},{key:'products' as const,label:'Sản phẩm & ảnh',Icon:Flower2},{key:'progress' as const,label:'Tiến trình xử lý',Icon:ListChecks}];
 return <div className="admin-order-editor" onInvalidCapture={e=>{const target=e.target as HTMLInputElement,panel=target.closest<HTMLElement>('[data-order-panel]');if(panel?.hidden){e.preventDefault();if(pendingInvalid.current)return;pendingInvalid.current=true;setActive(panel.dataset.orderPanel as DetailTab);requestAnimationFrame(()=>{pendingInvalid.current=false;target.focus();target.reportValidity();});}}}>
 <div className="order-editor-heading"><div><strong>{order.code}</strong><small>{c.name} · {order.snapshot.total==null?'Chờ báo giá':money(order.snapshot.total)}</small></div><span>{statusNames[savedStatus]}</span></div>
 <div className="order-detail-tabs" role="tablist" aria-label="Chi tiết yêu cầu">{tabs.map(({key,label,Icon},index)=><button key={key} type="button" id={'order-tab-'+key} role="tab" data-order-tab={key} aria-selected={active===key} aria-controls={'order-panel-'+key} tabIndex={active===key?0:-1} onClick={()=>setActive(key)} onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?2:(index+(e.key==='ArrowRight'?1:2))%3;setActive(tabs[next].key);document.getElementById('order-tab-'+tabs[next].key)?.focus();}}}><Icon size={17}/>{label}</button>)}</div>
 <div className="order-tab-panel" id="order-panel-customer" data-order-panel="customer" role="tabpanel" aria-labelledby="order-tab-customer" hidden={active!=='customer'}>
   <h3 className="editor-section-title">Thông tin người đặt</h3><div className="field-grid">{contactField('name','Tên người đặt','text',true)}{contactField('phone','Số điện thoại chính','tel',true)}{contactField('email','Email liên hệ','email')}{contactField('secondaryPhone','Số điện thoại phụ','tel')}</div>
  <label>Cách liên hệ ưu tiên<select name="customer.contactMethod" value={c.contactMethod||'phone'} onChange={e=>customer('contactMethod',e.target.value)}>{Object.entries(contactMethods).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
  <h3 className="editor-section-title">Thông tin giao hàng</h3><div className="field-grid">{contactField('recipient','Tên người nhận','text',!optionalDelivery)}{contactField('recipientPhone','Điện thoại người nhận','tel')}{contactField('date','Ngày giao mong muốn','date',!optionalDelivery)}{contactField('deliveryTime','Khung giờ mong muốn')}</div>{contactField('address','Địa chỉ nhận','text',!optionalDelivery)}<label>Ghi chú của khách<textarea name="customer.note" rows={2} value={c.note||''} maxLength={2000} onChange={e=>customer('note',e.target.value)}/></label>

 </div>
 <div className="order-tab-panel" id="order-panel-products" data-order-panel="products" role="tabpanel" aria-labelledby="order-tab-products" hidden={active!=='products'}>
 <div className="admin-summary"><p><b>Nguồn:</b> {c.source}</p><p><b>Giá hoàn thiện lúc gửi:</b> {order.snapshot.total==null?'Chờ cửa hàng báo giá':money(order.snapshot.total)}</p></div>
 <OrderVisuals snapshot={order.snapshot} pricing={order.pricing_snapshot} products={catalog?.products} recipes={catalog?.recipes}/>
 {order.snapshot.recipePricing&&<section className="admin-order-price"><strong>{order.snapshot.recipePricing.name}</strong><RecipePriceBreakdown quote={order.snapshot}/></section>}
 <AdminRequestBrief order={order} field={field} section="brief"/>
   {order.pricing_snapshot?.laborCost!=null&&<details className="internal-pricing"><summary>Định giá nội bộ tại thời điểm nhận</summary><p>Vốn thành phần: {order.pricing_snapshot.costKnown===false?'Chưa đủ giá vốn':money(order.pricing_snapshot.componentCost)}</p><p>Công hoàn thiện: {money(order.pricing_snapshot.laborCost)}</p><p>Số cành: {order.pricing_snapshot.branchCountKnown===false?'Theo quy cách bán, chưa xác định số cành':order.pricing_snapshot.branchCount}</p><p>Tỷ lệ cộng: {order.pricing_snapshot.markup}%</p><p>Cách tính công: {order.pricing_snapshot.laborMode==='goi'?'Trọn gói':'Theo cành'}</p></details>}

 </div>
 <div className="order-tab-panel" id="order-panel-progress" data-order-panel="progress" role="tabpanel" aria-labelledby="order-tab-progress" hidden={active!=='progress'}>
   <section className={'order-workflow '+(savedStatus==='completed'?'order-finished':'')}>
   <div className="order-workflow-heading"><strong>{statusNames[savedStatus]}</strong>{order.completed_at&&<small>Hoàn tất: {new Date(order.completed_at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</small>}</div>
   {savedStatus==='completed'?<><p>Đơn đã chuyển sang nhóm Hoàn tất, không còn trong danh sách đang xử lý.</p><button type="button" className="text-button" onClick={onCompleted}>Xem danh sách hoàn tất <ArrowRight size={14}/></button></>:savedStatus==='cancelled'?<p>Đơn đã hủy được giữ trong lịch sử.</p>:<>
    <p>Nhập giá chốt, phí giao và ghi nhận khách đồng ý trước khi chốt đơn. Sau khi giao xong, xác nhận hoàn tất để đóng đơn.</p>
    <div className="order-workflow-actions">{savedStatus==='new'&&<button type="button" onClick={()=>onTransition('contacting')}>Bắt đầu xử lý <ArrowRight size={14}/></button>}{['new','contacting','awaiting_confirmation'].includes(savedStatus)&&<button type="button" onClick={()=>onTransition('confirmed')}>Chốt đơn <Check size={14}/></button>}{savedStatus==='confirmed'&&<button type="button" onClick={()=>onTransition('preparing')}>Chuẩn bị chậu <ArrowRight size={14}/></button>}{['confirmed','preparing'].includes(savedStatus)&&<button type="button" onClick={()=>onTransition('delivering')}>Bắt đầu giao <ArrowRight size={14}/></button>}{allowed.includes('completed')&&!finishing&&<button className="finish-order-button" type="button" onClick={()=>setFinishing(true)}><CheckCircle2 size={15}/>Xác nhận hoàn tất đơn</button>}</div>
    {finishing&&<div className="order-completion-confirm"><p>Xác nhận chậu đã được giao và yêu cầu đã xử lý xong?</p><button type="button" className="button primary" data-complete-order onClick={()=>onTransition('completed')}>Hoàn tất đơn</button><button type="button" className="text-button" onClick={()=>setFinishing(false)}>Quay lại</button></div>}
   </>}
  </section>

 <AdminRequestBrief order={order} field={field} section="proposal"/>
   <h3 className="editor-section-title">Giá chốt và thanh toán</h3><div className="field-grid"><label>Giá hoàn thiện đã chốt (đ)<input name="confirmedTotal" type="number" min="0" value={order.confirmed_total??''} onChange={e=>field('confirmed_total',e.target.value)}/></label><label>Phí giao đã chốt (đ)<input name="deliveryFee" type="number" min="0" value={order.delivery_fee??''} onChange={e=>field('delivery_fee',e.target.value)}/></label></div>
  <label>Phương thức mong muốn<select name="customer.paymentMethod" value={c.paymentMethod||'discuss'} onChange={e=>customer('paymentMethod',e.target.value)}>{Object.entries(paymentMethods).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label><label>Tình trạng thanh toán<select name="paymentStatus" value={order.payment_status||'unpaid'} onChange={e=>field('payment_status',e.target.value)}>{Object.entries(paymentStatuses).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label><label>Ghi chú thanh toán<textarea name="paymentNote" rows={2} maxLength={1000} value={order.payment_note||''} onChange={e=>field('payment_note',e.target.value)} placeholder="Số tiền cọc hoặc nội dung đã thống nhất với khách…"/></label>
  <label>Ghi nhận khách đồng ý<textarea name="confirmation_note" rows={2} maxLength={1000} value={order.confirmation_note||''} onChange={e=>field('confirmation_note',e.target.value)}/></label>
  <label>Trạng thái đơn<select name="status" value={order.status} onChange={e=>field('status',e.target.value)}>{[savedStatus,...allowed].map(s=><option key={s} value={s}>{statusNames[s]}</option>)}</select></label>
  <label>Ghi chú nội bộ<textarea name="staff_note" rows={3} maxLength={2000} value={order.staff_note||''} onChange={e=>field('staff_note',e.target.value)}/></label><label>Thông báo mới cho khách<textarea name="public_note" rows={2} maxLength={1000} value={order.public_note||''} onChange={e=>field('public_note',e.target.value)}/></label>
 <section className="order-history"><h3>Lịch sử xử lý</h3>{eventError?<p className="error-message" role="alert">{eventError}<button className="text-button" type="button" onClick={()=>setReload(n=>n+1)}>Tải lại tiến trình</button></p>:events.length?events.map(event=><article className="order-history-item" key={event.id||event.created_at+event.status}><strong>{statusNames[event.status as Status]}</strong><small>{new Date(event.created_at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</small><p>{event.public_note}</p></article>):<p className="admin-note">Đang tải tiến trình…</p>}</section>
 </div></div>;
}
