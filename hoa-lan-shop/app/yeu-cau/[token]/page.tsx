import Link from 'next/link';
import {notFound} from 'next/navigation';
import {publicOrder} from '@/lib/shop';
import {money,moneyRange} from '@/lib/client';
import {RecipePriceBreakdown} from '@/components/recipe-price-summary';
import {OrderVisuals} from '@/components/order-visuals';
import '@/components/admin-order-tabs.css';
import {ContactActions} from '@/components/contact-actions';
import {BriefSummary,ProposalSummary} from '@/components/request-brief-summary';
import {statusNames,paymentStatuses,type Status} from '@/lib/types';
import {CheckCircle2,Flower2} from 'lucide-react';
import '@/components/customer-journey.css';
import '@/components/mobile-storefront.css';
export const dynamic='force-dynamic';
export const metadata={title:'Theo dõi yêu cầu — Hoa Lan',robots:{index:false,follow:false}};
const trackingMessage=(status:string)=>status==='completed'?'Yêu cầu đã hoàn tất. Cảm ơn bạn đã đặt hoa tại cửa hàng. Bạn vẫn có thể xem lại giá và lịch sử tại đây.':status==='cancelled'?'Yêu cầu đã được hủy. Lịch sử xử lý được giữ bên dưới để bạn tra cứu.':'Cửa hàng sẽ liên hệ người đặt để thống nhất mẫu, tổng giá và giao hàng. Giữ liên kết này và mã yêu cầu khi trao đổi.';
export default async function Page({params}:{params:Promise<{token:string}>}){
 const {token}=await params,order=await publicOrder(token);if(!order)notFound();
 const isWholesale=order.quote.orderType==='wholesale';
 const hasConfirmed=order.confirmedTotal!=null;
 const quoteText=order.quote.total==null?null:moneyRange(order.quote.totalMin??order.quote.total,order.quote.totalMax??order.quote.total)+(order.quote.hasQuoteOnly?' + báo giá riêng':'');
 const priceDisplay=hasConfirmed?money(order.confirmedTotal!):quoteText;
 const confirmed=['confirmed','preparing','delivering','completed'].includes(order.status);
 return <main className="tracking"><Link className="brand" href="/"><Flower2 strokeWidth={1}/><span>Hoa Lan</span></Link><div className="success-icon" style={{marginTop:30}}><CheckCircle2/></div><h1>{isWholesale?<>Theo dõi yêu cầu<br/>đặt hoa lan sỉ.</>:order.kind==='consultation'?<>Đã nhận ý tưởng<br/>chậu lan của bạn.</>:<>Theo dõi yêu cầu<br/>đặt chậu của bạn.</>}</h1><p className="help-text">{trackingMessage(order.status)}</p><div className="code">{order.code}</div><span className="eyebrow">{statusNames[order.status as Status]}</span>
 <ContactActions shop={order.contact} code={order.code}/>
 {order.completedAt&&<p className="help-text">Đã hoàn tất lúc {new Date(order.completedAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</p>}
 <RecipePriceBreakdown quote={order.quote}/><div className="tracking-box"><p>{hasConfirmed?(isWholesale?'Tổng tiền hàng đã chốt':'Giá chậu đã chốt'):isWholesale?'Tiền hàng sỉ dự kiến':order.kind==='consultation'?'Giá hoàn thiện':'Giá chậu dự kiến'}</p><strong className={priceDisplay==null?'tracking-empty-price':''}>{priceDisplay==null?'Chờ cửa hàng tư vấn và báo giá':priceDisplay}</strong>{isWholesale&&order.quote.wholesale&&<p className="help-text">{order.quote.wholesale.mode==='preorder'?'Sỉ đặt trước':'Sỉ tại cửa hàng'} · {order.quote.wholesale.totalQty} cành{order.quote.wholesale.depositMin!=null?' · Đặt cọc dự kiến ('+order.quote.wholesale.depositPercent+'%): '+moneyRange(order.quote.wholesale.depositMin,order.quote.wholesale.depositMax):''}</p>}<p className="help-text">{order.deliveryFee==null?'Phí giao: chờ xác nhận.':'Phí giao: '+money(order.deliveryFee)}{order.confirmedTotal!=null&&order.deliveryFee!=null&&<><br/>Tổng đã xác nhận: {money(order.confirmedTotal+order.deliveryFee)}</>}</p></div>
 <p className="help-text">Thanh toán: {paymentStatuses[order.paymentStatus as keyof typeof paymentStatuses]||paymentStatuses.unpaid}</p>
 <ProposalSummary proposal={order.proposal} confirmed={confirmed}/>{order.kind==='consultation'&&<BriefSummary brief={order.brief}/>}
 <OrderVisuals snapshot={order.quote}/>{!!order.quote.items.length&&<><h2 style={{fontSize:16,marginTop:25}}>{isWholesale?'Chi tiết đặt sỉ':order.kind==='consultation'?'Thành phần bạn đang cân nhắc':'Thành phần lúc gửi yêu cầu'}</h2><div className="summary-items" style={{marginBottom:30}}>{order.quote.items.map(i=><div key={i.productId}><span>{i.name}{i.automatic&&<small> · Đế đi kèm{i.includedInPot?' (đã gộp giá)':''}</small>}</span><b>× {i.quantity} {i.unit}</b></div>)}</div></>}
 {order.events.map((event:any,i:number)=><div className="tracking-event" key={i}><b>{statusNames[event.status as Status]}</b><p>{event.public_note}</p><small>{new Date(event.created_at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</small></div>)}<div className="admin-actions"><Link className="button primary" href="/">Về trang đặt chậu</Link><Link className="button secondary" href={'/yeu-cau/'+token}>Cập nhật tiến trình</Link></div></main>;
}
