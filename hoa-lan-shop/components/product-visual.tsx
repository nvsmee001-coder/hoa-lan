'use client';
import {useEffect,useState} from 'react';
import {Flower2} from 'lucide-react';
import type {PublicProduct,PublicRecipe} from '@/lib/types';

// Chỉ là lớp minh họa UI; không ghi đè link ảnh hay thay đổi danh mục gốc.
export function ProductVisual({product,caption=true}:{product:Pick<PublicProduct,'id'|'img'|'name'>;caption?:boolean}){
 const [failed,setFailed]=useState(false);useEffect(()=>setFailed(false),[product.img]);
 const index=/^s([1-9]|1[0-7])$/.test(product.id)?Number(product.id.slice(1))-1:-1;
 if(product.img&&!failed)return <span className="product-visual real-photo"><img src={product.img} alt={product.name} loading="lazy" onError={()=>setFailed(true)}/></span>;
 if(index>=0)return <span className="product-visual illustrative-photo" role="img" aria-label={'Ảnh minh họa: '+product.name} data-illustration="true" style={{backgroundPosition:`${index%5*25}% ${Math.floor(index/5)*100/3}%`}}>{caption&&<small>Ảnh minh họa</small>}</span>;
 return <span className="product-visual no-photo"><Flower2 size={32} strokeWidth={1}/><small>Chưa có ảnh thực tế</small></span>;
}
export function recipeImage(recipe:PublicRecipe){return recipe.image||({ 'm-mini':'/images/pink.webp','m-trang3':'/images/white.webp','m-vang5':'/images/yellow.webp','m-trangtim7':'/images/white.webp','m-vang9':'/images/yellow.webp'} as Record<string,string>)[recipe.id]||'';}
