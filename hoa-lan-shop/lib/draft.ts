import {resourceGroups,type ResourceGroup,type Choice} from './types';
import {normalizeFlowerColors,type FlowerColor} from './colors';
export const cartKey='hoa-lan-cart-v1',contactKey='hoa-lan-contact-v1';
export type DraftFilters={search:string;occasion:string;space:string;colors:FlowerColor[];min:string;max:string;sort:string;colorMode:'all'|'any';upperExclusive:boolean};
export type CartDraft={items:Choice[];sourceId:string;sourceName:string;budget:string;step:number;summaryTab:string;view:string;filters?:DraftFilters;ownedGroups?:ResourceGroup[]};
export function readCart(raw:string|null,now=Date.now()):CartDraft|null{
 try{const d=JSON.parse(raw||'null');if(d?.version!==1||!Number.isFinite(d.savedAt)||d.savedAt>now+60000||now-d.savedAt>7*86400000||!Array.isArray(d.items)||d.items.length>800)return null;
 if(d.items.some((i:any)=>!i||typeof i.productId!=='string'||i.productId.length>80||!Number.isFinite(i.quantity)||i.quantity<=0||i.quantity>10000)||new Set(d.items.map((i:Choice)=>i.productId)).size!==d.items.length)return null;
 const text=(key:string)=>typeof d.filters?.[key]==='string'?d.filters[key].slice(0,200):'';
 const filters:DraftFilters={search:text('search'),occasion:text('occasion'),space:text('space'),colors:normalizeFlowerColors(d.filters?.colors),min:/^\d{0,12}$/.test(text('min'))?text('min'):'',max:/^\d{0,12}$/.test(text('max'))?text('max'):'',sort:['asc','desc'].includes(text('sort'))?text('sort'):'featured',colorMode:d.filters?.colorMode==='any'?'any':'all',upperExclusive:d.filters?.upperExclusive===true};
 const ownedGroups=resourceGroups.filter(g=>Array.isArray(d.ownedGroups)&&d.ownedGroups.includes(g));
 return {items:d.items.map((i:Choice)=>({productId:i.productId,quantity:i.quantity})),sourceId:typeof d.sourceId==='string'?d.sourceId.slice(0,80):'',sourceName:typeof d.sourceName==='string'?d.sourceName.slice(0,200):'',budget:typeof d.budget==='string'&&/^\d{0,12}$/.test(d.budget)?d.budget:'',step:Number.isInteger(d.step)&&d.step>=0&&d.step<4?d.step:0,summaryTab:['chau','lan','go','decor'].includes(d.summaryTab)?d.summaryTab:'chau',view:['welcome','collection','builder','checkout','consultation','detail','wholesale','estimate'].includes(d.view)?d.view:'builder',filters,ownedGroups};
 }catch{return null;}
}
export function writeCart(draft:CartDraft,now=Date.now()){return JSON.stringify({...draft,version:1,savedAt:now});}
const contactFields=['name','phone','email','secondaryPhone','contactMethod','recipient','date','address','recipientPhone','deliveryTime','paymentMethod','note','deliveryLater'];
export function readContact(raw:string|null,now=Date.now()):Record<string,string>{try{const d=JSON.parse(raw||'null');if(d?.version!==1||!Number.isFinite(d.savedAt)||d.savedAt>now+60000||now-d.savedAt>86400000)return {};return cleanContact(d.fields||{});}catch{return {};}}
export function cleanContact(fields:Record<string,unknown>){return Object.fromEntries(contactFields.filter(k=>typeof fields[k]==='string').map(k=>[k,(fields[k] as string).slice(0,2000)]));}
export function writeContact(fields:Record<string,unknown>,now=Date.now()){return JSON.stringify({version:1,savedAt:now,fields:cleanContact(fields)});}
export function matchesBudget(price:number|null,min:string,max:string,exclusive=false){return !(min||max)||(price!==null&&(!min||price>=Number(min))&&(!max||(exclusive?price<Number(max):price<=Number(max))));}
