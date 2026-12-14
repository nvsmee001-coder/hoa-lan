'use client';
import {useEffect,useState} from 'react';
import {Check,CheckCircle2,ArrowRight} from 'lucide-react';
import {phonePattern} from '@/lib/contact-validation';
import {money} from '@/lib/client';
import {RecipePriceBreakdown} from './recipe-price-summary';
import {statusNames,orderTransitions,paymentMethods,paymentStatuses,contactMethods,type Status} from '@/lib/types';

export function AdminOrderFields({order,savedStatus,field,onTransition,onCompleted}:{order:any;savedStatus:Status;field:(key:string,value:any)=>void;onTransition:(status:Status)=>void;onCompleted:()=>void}){
 const [finishing,setFinishing]=useState(false);
 useEffect(()=>setFinishing(false),[order.id,savedStatus]);
 const customer=(key:string,value:string)=>field('customer',{...order.customer,[key]:value});
 const c=order.customer,allowed=orderTransitions[savedStatus];
 const contactField=(key:string,label:string,type='text',required=false)=><label key={key}>{label}<input name={'customer.'+key} type={type} pattern={type==='tel'?phonePattern:undefined} value={c[key]||''} required={required} maxLength={key==='email'?254:key==='address'?500:key==='note'?2000:150} onChange={e=>customer(key,e.target.value)}/></label>;
 return <>
  {order.snapshot.recipePricing&&<section className="admin-order-price"><strong>{order.snapshot.recipePricing.name}</strong><RecipePriceBreakdown quote={order.snapshot}/></section>}
  <section className={'order-workflow '+(savedStatus==='completed'?'order-finished':'')}>
   <div className="order-workflow-heading"><strong>{statusNames[savedStatus]}</strong>{order.completed_at&&<small>Hoàn tất: {new Date(order.completed_at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</small>}</div>
   {savedStatus==='completed'?<><p>Đơn đã chuyển sang nhóm Hoàn tất, không còn trong danh sách đang xử lý.</p><button type="button" className="text-button" onClick={onCompleted}>Xem danh sách hoàn tất <ArrowRight size={14}/></button></>:savedStatus==='cancelled'?<p>Đơn đã hủy được giữ trong lịch sử.</p>:<>
    <p>Nhập giá chốt, phí giao và ghi nhận khách đồng ý trước khi chốt đơn. Sau khi giao xong, xác nhận hoàn tất để đóng đơn.</p>
    <div className="order-workflow-actions">{savedStatus==='new'&&<button type="button" onClick={()=>onTransition('contacting')}>Bắt đầu xử lý <ArrowRight size={14}/></button>}{['new','contacting','awaiting_confirmation'].includes(savedStatus)&&<button type="button" onClick={()=>onTransition('confirmed')}>Chốt đơn <Check size={14}/></button>}{savedStatus==='confirmed'&&<button type="button" onClick={()=>onTransition('preparing')}>Chuẩn bị chậu <ArrowRight size={14}/></button>}{['confirmed','preparing'].includes(savedStatus)&&<button type="button" onClick={()=>onTransition('delivering')}>Bắt đầu giao <ArrowRight size={14}/></button>}{allowed.includes('completed')&&!finishing&&<button className="finish-order-button" type="button" onClick={()=>setFinishing(true)}><CheckCircle2 size={15}/>Xác nhận hoàn tất đơn</button>}</div>
    {finishing&&<div className="order-completion-confirm"><p>Xác nhận chậu đã được giao và yêu cầu đã xử lý xong?</p><button type="button" className="button primary" data-complete-order onClick={()=>onTransition('completed')}>Hoàn tất đơn</button><button type="button" className="text-button" onClick={()=>setFinishing(false)}>Quay lại</button></div>}
   </>}
  </section>
  <h3 className="editor-section-title">Thông tin người đặt</h3><div className="field-grid">{contactField('name','Tên người đặt','text',true)}{contactField('phone','Số điện thoại chính','tel',true)}{contactField('email','Email liên hệ','email')}{contactField('secondaryPhone','Số điện thoại phụ','tel')}</div>
  <label>Cách liên hệ ưu tiên<select name="customer.contactMethod" value={c.contactMethod||'phone'} onChange={e=>customer('contactMethod',e.target.value)}>{Object.entries(contactMethods).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
  <h3 className="editor-section-title">Thông tin giao hàng</h3><div className="field-grid">{contactField('recipient','Tên người nhận','text',true)}{contactField('recipientPhone','Điện thoại người nhận','tel')}{contactField('date','Ngày giao mong muốn','date',true)}{contactField('deliveryTime','Khung giờ mong muốn')}</div>{contactField('address','Địa chỉ nhận','text',true)}<label>Ghi chú của khách<textarea name="customer.note" rows={2} value={c.note||''} maxLength={2000} onChange={e=>customer('note',e.target.value)}/></label>
  <div className="admin-summary"><p><b>Nguồn:</b> {c.source}</p>{order.snapshot.items.map((i:any)=><p key={i.productId}>{i.name} × {i.quantity} {i.unit}{i.automatic?' · Đế tự thêm':''}{i.includedInPot?' · Đã nằm trong giá chậu':''}</p>)}<p><b>Giá hoàn thiện lúc gửi:</b> {money(order.snapshot.total)}</p></div>
  {order.pricing_snapshot?.laborCost!=null&&<details className="internal-pricing"><summary>Định giá nội bộ tại thời điểm nhận</summary><p>Vốn thành phần: {money(order.pricing_snapshot.componentCost)}</p><p>Công hoàn thiện: {money(order.pricing_snapshot.laborCost)}</p><p>Số cành: {order.pricing_snapshot.branchCount}</p><p>Tỷ lệ cộng: {order.pricing_snapshot.markup}%</p><p>Cách tính công: {order.pricing_snapshot.laborMode==='goi'?'Trọn gói':'Theo cành'}</p></details>}
  <h3 className="editor-section-title">Giá chốt và thanh toán</h3><div className="field-grid"><label>Giá hoàn thiện đã chốt (đ)<input name="confirmedTotal" type="number" min="0" value={order.confirmed_total??''} onChange={e=>field('confirmed_total',e.target.value)}/></label><label>Phí giao đã chốt (đ)<input name="deliveryFee" type="number" min="0" value={order.delivery_fee??''} onChange={e=>field('delivery_fee',e.target.value)}/></label></div>
  <label>Phương thức mong muốn<select name="customer.paymentMethod" value={c.paymentMethod||'discuss'} onChange={e=>customer('paymentMethod',e.target.value)}>{Object.entries(paymentMethods).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label><label>Tình trạng thanh toán<select name="paymentStatus" value={order.payment_status||'unpaid'} onChange={e=>field('payment_status',e.target.value)}>{Object.entries(paymentStatuses).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label><label>Ghi chú thanh toán<textarea name="paymentNote" rows={2} maxLength={1000} value={order.payment_note||''} onChange={e=>field('payment_note',e.target.value)} placeholder="Số tiền cọc hoặc nội dung đã thống nhất với khách…"/></label>
  <label>Ghi nhận khách đồng ý<textarea name="confirmation_note" rows={2} maxLength={1000} value={order.confirmation_note||''} onChange={e=>field('confirmation_note',e.target.value)}/></label>
  <label>Trạng thái đơn<select name="status" value={order.status} onChange={e=>field('status',e.target.value)}>{[savedStatus,...allowed].map(s=><option key={s} value={s}>{statusNames[s]}</option>)}</select></label>
  <label>Ghi chú nội bộ<textarea name="staff_note" rows={3} maxLength={2000} value={order.staff_note||''} onChange={e=>field('staff_note',e.target.value)}/></label><label>Thông báo mới cho khách<textarea name="public_note" rows={2} maxLength={1000} value={order.public_note||''} onChange={e=>field('public_note',e.target.value)}/></label>
 </>;
}
