'use client';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import './pagination.css';

export function Pagination({total,page,pageSize=6,onChange,label,disabled=false}:{total:number;page:number;pageSize?:number;onChange:(page:number)=>void;label:string;disabled?:boolean}){
 const pages=Math.max(1,Math.ceil(total/pageSize));
 if(pages<=1)return null;
 const current=Math.min(Math.max(page,1),pages);
 const start=Math.max(1,Math.min(current-1,pages-2));
 const numbers=Array.from({length:Math.min(3,pages)},(_,i)=>start+i),lastNumber=numbers[numbers.length-1];
 const button=(n:number)=><button key={n} type="button" aria-label={'Trang '+n} aria-current={n===current?'page':undefined} disabled={disabled} onClick={()=>onChange(n)}>{n}</button>;
 return <nav className="list-pagination" aria-label={label}>
  <span className="pagination-range" aria-live="polite">{(current-1)*pageSize+1}–{Math.min(current*pageSize,total)} / {total}</span>
  <div className="pagination-buttons">
   <button type="button" aria-label="Trang trước" disabled={disabled||current===1} onClick={()=>onChange(current-1)}><ChevronLeft size={16}/></button>
   {start>1&&<>{button(1)}{start>2&&<span>…</span>}</>}
   {numbers.map(button)}
   {lastNumber<pages&&<>{lastNumber<pages-1&&<span>…</span>}{button(pages)}</>}
   <button type="button" aria-label="Trang sau" disabled={disabled||current===pages} onClick={()=>onChange(current+1)}><ChevronRight size={16}/></button>
  </div>
 </nav>;
}
