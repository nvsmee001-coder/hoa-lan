export class ShopError extends Error {constructor(message:string,public status=400){super(message);}}
export function fail(message:string,status=400):never{throw new ShopError(message,status);}
export function clean(value:unknown,label:string,max=150,required=true){if(typeof value!=='string'||value.length>max||required&&!value.trim())fail(label+' không hợp lệ.');return (value as string).trim();}
export function amount(value:unknown,label:string,max=1e9){if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0||value>max)fail(label+' không hợp lệ.');return value as number;}
export function decimal(value:unknown,label:string,max:number){if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>max)fail(label+' không hợp lệ.');return value;}
import {imageUrl as normalizeImage} from './shared/images.cjs';
export function imageUrl(value:unknown){try{return normalizeImage(value);}catch(e){fail((e as Error).message);}}
