export const money=(n:number)=>Math.round(n).toLocaleString('vi-VN')+' ₫';
export function moneyRange(min:number|null|undefined,max?:number|null|undefined){if(min==null&&max==null)return 'Liên hệ báo giá';const a=min??max!,b=max??min!;return a===b?money(a):Math.round(a).toLocaleString('vi-VN')+' – '+Math.round(b).toLocaleString('vi-VN')+' ₫';}
export const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase();
export async function api<T=any>(path:string,method='GET',body?:unknown):Promise<T>{const r=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});const data=await r.json();if(!r.ok)throw new Error(data.error||'Có lỗi khi kết nối. Vui lòng thử lại.');return data;}
export function requestId(){return globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);}
