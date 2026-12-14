'use strict';
// Only explicit color metadata is read. Never infer from a product name or image.
const flowerPalette=[
 {id:'white',label:'Trắng',hex:'#ffffff'},{id:'cream',label:'Kem',hex:'#f4e6c1'},
 {id:'yellow',label:'Vàng',hex:'#e9c64d'},{id:'orange',label:'Cam',hex:'#e89149'},
 {id:'pink',label:'Hồng',hex:'#e4a1bc'},{id:'red',label:'Đỏ',hex:'#b84d57'},
 {id:'purple',label:'Tím',hex:'#9875b1'},{id:'green',label:'Xanh lá',hex:'#8ca669'},
 {id:'blue',label:'Xanh dương',hex:'#789ec0'},{id:'brown',label:'Nâu',hex:'#9e795d'}
];
const norm=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d').trim().replace(/\s+/g,' ');
const labels=new Map(flowerPalette.flatMap(c=>[[norm(c.label),c.id],[c.id,c.id]]));
function normalizeFlowerColors(value){return [...new Set((Array.isArray(value)?value:[]).filter(id=>flowerPalette.some(c=>c.id===id)))];}
function legacyFlowerColors(value){return normalizeFlowerColors(String(value||'').split(/[,;/|]+/).map(part=>labels.get(norm(part))).filter(Boolean));}
function productFlowerColors(product){return Array.isArray(product.flowerColors)?normalizeFlowerColors(product.flowerColors):legacyFlowerColors(product.color);}
function colorLabel(ids){return flowerPalette.filter(c=>ids.includes(c.id)).map(c=>c.label).join(', ');}
function recipeFlowerColors(recipe,products){
 const flowers=recipe.items.map(i=>products.find(p=>p.id===i.productId)).filter(p=>p?.f==='lan');
 const ids=flowerPalette.filter(c=>flowers.some(p=>productFlowerColors(p).includes(c.id))).map(c=>c.id);
 return {ids,complete:flowers.length>0&&flowers.every(p=>productFlowerColors(p).length>0)};
}
function matchesFlowerColors(actual,selected,mode='all'){return !selected.length||(mode==='any'?selected.some(id=>actual.includes(id)):selected.every(id=>actual.includes(id)));}
module.exports={flowerPalette,normalizeFlowerColors,legacyFlowerColors,productFlowerColors,recipeFlowerColors,colorLabel,matchesFlowerColors};
