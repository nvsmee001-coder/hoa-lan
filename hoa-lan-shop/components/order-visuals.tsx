import {ProductVisual,RecipeVisual} from './product-visual';
import {recoverVisuals} from '@/lib/visual-snapshot';
export function OrderVisuals({snapshot,pricing={},products=[],recipes=[]}:{snapshot:Record<string,any>;pricing?:Record<string,any>;products?:any[];recipes?:any[]}){
 const visual=recoverVisuals(snapshot,pricing),recipe=visual.recipe;
 const renderItems=()=> <div className="order-component-grid">{visual.items.map((i:any)=>{const current=products.find(p=>p.id===i.productId),img=i.img||current?.img||'',isCurrent=!i.img&&!!current?.img;return <article key={i.productId} className="order-component"><ProductVisual product={{id:i.productId,name:i.name,img}} caption={false}/><div><strong>{i.name}</strong><span>× {i.quantity} {i.unit}</span>{i.automatic&&<small>Đế tự đi kèm{i.includedInPot?' · đã gộp giá':''}</small>}{isCurrent&&<small>Ảnh danh mục hiện tại</small>}</div></article>;})}</div>;
 if(!recipe)return <section className="order-products"><h3>Thành phần đã chọn</h3>{visual.items.length?renderItems():<p>Khách cần tư vấn, chưa chọn thành phần từ cửa hàng.</p>}</section>;
 const current=recipes.find(r=>r.id===recipe.id),image=recipe.image||current?.image||'';
 return <section className="order-products"><h3>Mẫu chậu tham khảo</h3><div className="order-recipe-photo"><RecipeVisual recipe={{id:recipe.id,name:recipe.name,image}}/><div><strong>{recipe.name}</strong><p>{recipe.modified?'Khách đã tùy chỉnh; ảnh thể hiện mẫu gốc.':'Cấu hình theo mẫu lúc gửi yêu cầu.'}</p>{!recipe.image&&image&&<small>Ảnh danh mục hiện tại, đơn cũ chưa có ảnh lưu.</small>}</div></div><details className="order-component-details" open={!!recipe.modified||!image}><summary>Xem từng thành phần ({visual.items.length})</summary>{renderItems()}</details></section>;
}
