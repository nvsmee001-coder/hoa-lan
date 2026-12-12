import type {Product,Recipe,Settings,Guide,LaborMode} from './types';
import catalog from './internal/catalog.json';
import templates from './internal/templates.json';
import {migrateProduct,migrateSettings,migrateRecipe} from './catalog-migration';

// Bản chụp nguyên dữ liệu nội bộ, không suy diễn tên, quy cách, màu, ảnh hay sức chứa.
export const products:Product[]=catalog.products.map(migrateProduct);
export const settings:Settings=migrateSettings({...catalog.settings,tagline:'',phone:'',quoteMinutes:30,revision:1});
export const recipes:Recipe[]=templates.items.map(t=>migrateRecipe({
 id:t.id,name:t.name,subtitle:t.description,occasion:t.occasion,space:'',colors:t.colors,
 image:t.img,published:t.status==='published',featured:false,laborMode:t.laborMode as LaborMode,
 items:t.lines.map(line=>({productId:line.productId,quantity:line.qty}))
},products));
export const guides:Guide[]=[];
