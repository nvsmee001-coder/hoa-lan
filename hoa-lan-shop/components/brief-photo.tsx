'use client';
import {useState} from 'react';
export function BriefPhoto({id,alt}:{id:string;alt:string}){const [failed,setFailed]=useState(false);return failed?<span className="brief-photo-unavailable">Ảnh đã hết thời hạn lưu hoặc chưa tải được.</span>:<a href={'/api/customer-media/'+id} target="_blank" rel="noreferrer"><img src={'/api/customer-media/'+id} alt={alt} loading="lazy" onError={()=>setFailed(true)}/></a>;}
