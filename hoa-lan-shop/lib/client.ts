export const money=(n:number)=>Math.round(n).toLocaleString('vi-VN')+' ₫';
export const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase();
export async function api<T=any>(path:string,method='GET',body?:unknown):Promise<T>{const r=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});const data=await r.json();if(!r.ok)throw new Error(data.error||'Có lỗi khi kết nối. Vui lòng thử lại.');return data;}
export function requestId(){return globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);}
