'use client';
import {flowerPalette,productFlowerColors,recipeFlowerColors,colorLabel} from '@/lib/colors';
export function FlowerColorEditor({product,field}:{product:any;field:(key:string,value:unknown)=>void}){
 const selected=productFlowerColors(product);
 return <fieldset className="flower-color-editor"><legend>Màu hoa dùng để lọc</legend><p>Chọn màu có trên cành hoa thực tế. Hoa phối màu có thể chọn nhiều màu; chưa xác định thì để trống.</p><div className="color-options">{flowerPalette.map(c=><label key={c.id}><input type="checkbox" name={'flowerColor_'+c.id} checked={selected.includes(c.id)} onChange={e=>field('flowerColors',e.target.checked?[...selected,c.id]:selected.filter(id=>id!==c.id))}/><i className="swatch" style={{background:c.hex}}/>{c.label}</label>)}</div>{!selected.length&&<small>Chưa có màu để lọc. Sản phẩm vẫn có thể nhận đặt.</small>}</fieldset>;
}
export function RecipeColors({recipe,products}:{recipe:any;products:any[]}){
 const colors=recipeFlowerColors(recipe,products);
 return <section className="flower-color-editor"><h3>Màu hoa của mẫu</h3><p>{colorLabel(colors.ids)||'Chưa phân loại màu'}</p>{!colors.complete&&<small>Có hoa chính chưa gắn màu. Chỉnh màu tại sản phẩm hoa; bộ lọc chỉ dùng màu đã xác định.</small>}{recipe.colors&&<details><summary>Ghi chú màu cũ để đối chiếu</summary><p>{recipe.colors}</p></details>}</section>;
}
