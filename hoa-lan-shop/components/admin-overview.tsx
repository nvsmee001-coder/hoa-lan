'use client';
import {Flower2,Package,TreePine,Leaf,Layers,Archive,ArrowUpRight,ClipboardList,ImageOff,CheckCircle2,Clock3} from 'lucide-react';
import {groupNames,statusNames,type Group,type Status} from '@/lib/types';

export const componentInfo={
 lan:{icon:Flower2,description:'Loại hoa chính, giá và số lượng theo cành.'},
 chau:{icon:Package,description:'Chậu, bình và quy tắc đế bắt buộc đi kèm.'},
 base:{icon:Layers,description:'Đế đi kèm chậu, gộp giá hoặc tính riêng.'},
 go:{icon:TreePine,description:'Gỗ, lũa làm dáng và đỡ cây.'},
 decor:{icon:Leaf,description:'Cây lá phụ, cỏ, hoa phụ, trúc và decor.'},
 tt:{icon:Archive,description:'Vật tư cũ đã gộp công, không bán riêng.'}
};
export const componentOrder:Group[]=['lan','chau','base','go','decor','tt'];

export function ComponentGroups({data,active,onSelect}:{data:any;active?:string;onSelect:(group:Group)=>void}){
 return <div className="component-group-cards">{componentOrder.map(g=>{
  const items=data.products.filter((p:any)=>p.f===g),ready=items.filter((p:any)=>!p.issue).length;
  const Icon=componentInfo[g].icon;
  return <button key={g} type="button" data-component-group={g} className={active===g?'active':''} aria-pressed={active===g} onClick={()=>onSelect(g)}>
   <span className={'group-card-icon group-'+g}><Icon size={20}/></span>
   <span className="group-card-name">{groupNames[g]}<b>{items.length}</b></span>
   <small>{g==='tt'?'Chỉ lưu trữ':items.length?ready+' sẵn sàng · '+(items.length-ready)+' cần xem':'Chưa có sản phẩm'}</small>
  </button>;
 })}</div>;
}

export function AdminOverview({data,orders,onOpen,onOrder}:{data:any;orders:any[];onOpen:(tab:'orders'|'product'|'recipe'|'settings',group?:string,status?:string)=>void;onOrder:(order:any)=>void}){
 const live=data.products.filter((p:any)=>p.f!=='tt');
 const ready=live.filter((p:any)=>!p.issue).length;
 const missing=live.filter((p:any)=>!p.img).length;
 const recipeReady=data.recipes.filter((r:any)=>r.published&&!r.issues.length).length;
 const counts:Record<string,number>=data.overview?.ordersByStatus||{};
 const total=Object.values(counts).reduce((sum,n)=>sum+n,0);
 const processing=['contacting','awaiting_confirmation','confirmed','preparing','delivering'].reduce((sum,s)=>sum+(counts[s]||0),0);
 return <div className="admin-overview">
  <div className="overview-metrics">
   <button onClick={()=>onOpen('orders','','new')}><ClipboardList size={20}/><span>Yêu cầu mới</span><strong>{counts.new||0}</strong><small>{total} yêu cầu đã nhận</small><ArrowUpRight size={16}/></button>
   <button onClick={()=>onOpen('orders')}><Clock3 size={20}/><span>Đang xử lý</span><strong>{processing}</strong><small>Từ liên hệ đến giao hàng</small><ArrowUpRight size={16}/></button>
   <button onClick={()=>onOpen('product')}><CheckCircle2 size={20}/><span>Thành phần sẵn sàng</span><strong>{ready}<em> / {live.length}</em></strong><small>{live.length-ready} mục cần kiểm tra</small><ArrowUpRight size={16}/></button>
   <button onClick={()=>onOpen('recipe')}><Flower2 size={20}/><span>Mẫu có thể đặt</span><strong>{recipeReady}<em> / {data.recipes.length}</em></strong><small>Đã rà thành phần và bảng giá</small><ArrowUpRight size={16}/></button>
  </div>
  <section className="overview-section" aria-label="Danh mục thiếu thông tin"><div className="overview-section-heading"><div><h2>Chờ bổ sung thông tin</h2><p>Các mục này đã lưu trong admin và chưa hiển thị để đặt hàng.</p></div></div><button className="overview-task" data-overview-incomplete="product" onClick={()=>onOpen('product','','incomplete')}><Package size={18}/><span>Thành phần thiếu thông tin<small>Tên, đơn vị bán, giá theo cách bán hoặc dữ liệu đế bắt buộc</small></span><b>{data.review.incompleteProducts||0} mục</b></button><button className="overview-task" data-overview-incomplete="recipe" onClick={()=>onOpen('recipe','','incomplete')}><Flower2 size={18}/><span>Mẫu chậu thiếu thông tin<small>Tên mẫu, hoa chính, một chậu và thông tin thành phần</small></span><b>{data.review.incompleteRecipes||0} mục</b></button></section>
  <section className="overview-section"><div className="overview-section-heading"><div><h2>Danh mục thành phần</h2><p>Quản lý từng nhóm theo đúng cấu trúc chậu lan.</p></div><button className="text-button" onClick={()=>onOpen('product')}>Xem tất cả <ArrowUpRight size={14}/></button></div><ComponentGroups data={data} onSelect={g=>onOpen('product',g)}/></section>
  <div className="overview-bottom">
   <section className="overview-section"><div className="overview-section-heading"><div><h2>Việc cần hoàn thiện</h2><p>Chuẩn bị danh mục trước khi nhận đặt.</p></div></div>
    <button className="overview-task" onClick={()=>onOpen('recipe')}><Flower2 size={18}/><span>Cấu hình mẫu chậu<small>Kiểm tra thành phần và một chậu mỗi mẫu</small></span><b>{data.review.recipes} cần sửa</b></button>
    <button className="overview-task" onClick={()=>onOpen('settings')}><Layers size={18}/><span>Thông số định giá<small>Sửa và lưu để áp dụng giá mới</small></span><b>Mở thiết lập</b></button>
    <button className="overview-task" onClick={()=>onOpen('product')}><ImageOff size={18}/><span>Ảnh sản phẩm thực tế<small>Ảnh minh họa không thay thế ảnh hàng thật</small></span><b>{missing} thiếu ảnh</b></button>
   </section>
   <section className="overview-section"><div className="overview-section-heading"><div><h2>Yêu cầu gần đây</h2><p>Nhấn yêu cầu để mở thông tin xử lý.</p></div><button className="text-button" onClick={()=>onOpen('orders')}>Tất cả <ArrowUpRight size={14}/></button></div>
    {orders.slice(0,4).map(o=><button className="overview-recent" key={o.id} onClick={()=>onOrder(o)}><span><strong>{o.code}</strong><small>{o.customer.name} · {new Date(o.created_at).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</small></span><em>{statusNames[o.status as Status]}</em></button>)}
    {!orders.length&&<div className="overview-no-orders"><ClipboardList size={26}/><p>Chưa có yêu cầu đặt chậu</p><small>Yêu cầu khách gửi sẽ xuất hiện tại đây.</small></div>}
   </section>
  </div>
 </div>;
}
