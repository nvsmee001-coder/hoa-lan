import type {Product,Recipe} from '../types';
export type FlowerColor='white'|'cream'|'yellow'|'orange'|'pink'|'red'|'purple'|'green'|'blue'|'brown';
export const flowerPalette:{id:FlowerColor;label:string;hex:string}[];
export function normalizeFlowerColors(value:unknown):FlowerColor[];
export function legacyFlowerColors(value:unknown):FlowerColor[];
export function productFlowerColors(product:Pick<Product,'color'|'flowerColors'>):FlowerColor[];
export function colorLabel(ids:FlowerColor[]):string;
export function recipeFlowerColors(recipe:Pick<Recipe,'items'>,products:Pick<Product,'id'|'f'|'color'|'flowerColors'>[]):{ids:FlowerColor[];complete:boolean};
export function matchesFlowerColors(actual:FlowerColor[],selected:FlowerColor[],mode?:'all'|'any'):boolean;
