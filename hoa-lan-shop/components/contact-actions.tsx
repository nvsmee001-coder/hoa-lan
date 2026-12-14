'use client';
import {useState} from 'react';
import {Phone,MessageCircle,Copy,Check,ArrowUpRight} from 'lucide-react';
import type {ShopContact} from '@/lib/types';
export function ContactActions({shop,code,onConsult,compact=false}:{shop:ShopContact;code?:string;onConsult?:()=>void;compact?:boolean}){
 const [copied,setCopied]=useState(false),[copyError,setCopyError]=useState(false),phone=(shop.phone||'').replace(/[^\d+]/g,''),zalo=(shop.zaloPhone||'').replace(/\D/g,'');
 return <div className={'contact-actions '+(compact?'compact-contact':'')}><div><strong>{code?'Trao đổi với cửa hàng':'Cần người cùng bạn chọn?'}</strong><p>{code?'Gửi mã '+code+' để nhân viên xem đúng ý tưởng của bạn.':'Bạn có thể trao đổi trước khi quyết định.'}</p></div><div className="contact-buttons">{zalo&&<a className="contact-zalo" href={'https://zalo.me/'+zalo} target="_blank" rel="noreferrer"><MessageCircle size={16}/>Nhắn Zalo<ArrowUpRight size={13}/></a>}{phone&&<a href={'tel:'+phone}><Phone size={15}/>{shop.phone}</a>}{onConsult&&<button type="button" onClick={onConsult}>Để cửa hàng tư vấn<ArrowUpRight size={14}/></button>}{code&&<button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(code);setCopied(true);setCopyError(false);}catch{setCopyError(true);}}}>{copied?<Check size={14}/>:<Copy size={14}/ >}{copied?'Đã sao chép mã':'Sao chép mã'}</button>}</div>{shop.contactHours&&<small>{shop.contactHours}</small>}{copyError&&<small role="status">Bạn có thể chọn và sao chép mã {code} ở đầu trang.</small>}</div>;
}
