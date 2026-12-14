'use client';
import {useEffect,useState} from 'react';
import {Flower2} from 'lucide-react';
import type {PublicProduct,PublicRecipe} from '@/lib/types';
import {displayImage} from '@/lib/shared/images.cjs';
function Visual({src,name,kind,caption}:{src:string;name:string;kind:'product'|'recipe';caption:boolean}){
 const [failed,setFailed]=useState(false);useEffect(()=>setFailed(false),[src]);
 return <span className={kind==='recipe'?'recipe-visual '+(src&&!failed?'has-photo':'missing-photo'):'product-visual '+(src&&!failed?'real-photo':'no-photo')}>
 {src&&!failed?<img src={src} alt={name||'Ảnh sản phẩm'} loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>:<span className="recipe-image-empty"><Flower2 size={28} strokeWidth={1}/><span>{failed?'Không tải được ảnh':'Chưa có ảnh'}</span></span>}
 {caption&&kind==='recipe'&&src&&!failed&&<small>Ảnh mẫu tham khảo</small>}</span>;
}
export function ProductVisual({product,caption=true}:{product:Pick<PublicProduct,'id'|'img'|'name'>;caption?:boolean}){return <Visual src={displayImage(product.img)} name={product.name} kind="product" caption={caption}/>;}
export function recipeImage(recipe:Pick<PublicRecipe,'id'|'image'>){return displayImage(recipe.image);}
export function RecipeVisual({recipe,caption=true}:{recipe:Pick<PublicRecipe,'id'|'name'|'image'>;caption?:boolean}){return <Visual src={recipeImage(recipe)} name={recipe.name} kind="recipe" caption={caption}/>;}
