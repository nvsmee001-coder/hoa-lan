'use client';
import {useRef,useState} from 'react';
import {Upload,Link as LinkIcon,CheckCircle2,AlertCircle,LoaderCircle} from 'lucide-react';
import {api,requestId} from '@/lib/client';
import {optimizePhoto} from '@/lib/client-photo';
import {groups,groupNames,type Group} from '@/lib/types';
import {ProductVisual} from './product-visual';
import './catalog-drafts.css';
type Job={key:string;label:string;file?:File;image:string;state:'waiting'|'running'|'done'|'error';id?:string;error?:string};
export function CatalogBatchImport({kind,group,onStart,onFinish,onClose,onEdit}:{kind:'product'|'recipe';group:string;onStart:()=>void;onFinish:()=>Promise<void>;onClose:()=>void;onEdit:(id:string)=>void}){
 const [selectedGroup,setGroup]=useState<Group>(groups.includes(group as Group)&&group!=='tt'?group as Group:'lan'),[links,setLinks]=useState(''),[files,setFiles]=useState<File[]>([]),[jobs,setJobs]=useState<Job[]>([]),[running,setRunning]=useState(false),[error,setError]=useState('');
 const fileInput=useRef<HTMLInputElement>(null),lock=useRef(false);
 async function run(retry=false){
  if(lock.current)return;const urls=[...new Set(links.split(/\r?\n/).map(s=>s.trim()).filter(Boolean))];
  const work=retry?jobs.filter(j=>j.state==='error'): [...files.map(file=>({key:requestId(),label:file.name.slice(0,200),file,image:'',state:'waiting' as const})),...urls.map(image=>({key:requestId(),label:'Link ảnh',image,state:'waiting' as const}))] as Job[];
  if(!work.length||(!retry&&work.length>50)){setError('Chọn từ 1 đến 50 ảnh hoặc link trong một đợt.');return;}
  lock.current=true;setRunning(true);setError('');onStart();if(!retry)setJobs(work);
  const update=(job:Job)=>setJobs(list=>list.map(j=>j.key===job.key?{...job}:j));
  try{for(const job of work){job.state='running';job.error='';update(job);try{
    if(!job.image&&job.file){const photo=await optimizePhoto(job.file,390000),form=new FormData();form.append('image',photo,'catalog.jpg');const response=await fetch('/api/catalog-media',{method:'POST',body:form}),data=await response.json();if(!response.ok)throw new Error(data.error||'Chưa tải được ảnh.');job.image=data.url;update(job);}
    const result=await api('admin/catalog/import','POST',{requestId:job.key,kind,group:selectedGroup,images:[{image:job.image,sourceLabel:job.label}]});job.id=result.ids[0];job.state='done';
   }catch(e){job.state='error';job.error=(e as Error).message;}update(job);
  }}finally{try{await onFinish();}catch(e){setError('Đã xử lý ảnh nhưng chưa tải lại được danh mục. '+(e as Error).message);}setRunning(false);lock.current=false;}
 }
 const done=jobs.filter(j=>j.state==='done').length,failed=jobs.filter(j=>j.state==='error').length;
 return <section className="catalog-batch-import" aria-label="Nạp ảnh hàng loạt"><header><div><h3>Nạp ảnh tạo {kind==='recipe'?'mẫu chậu':'thành phần'}</h3><p>Mỗi ảnh có một mã riêng. Bổ sung thông tin dần; mục thiếu dữ liệu bắt buộc được giữ trong admin.</p></div><button className="text-button" type="button" disabled={running} onClick={onClose}>Đóng</button></header>
  {!jobs.length?<fieldset disabled={running}>{kind==='product'&&<label>Nhóm cho đợt nạp này<select aria-label="Nhóm ảnh nạp" value={selectedGroup} onChange={e=>setGroup(e.target.value as Group)}>{groups.filter(g=>g!=='tt').map(g=><option value={g} key={g}>{groupNames[g]}</option>)}</select></label>}<div className="batch-inputs"><div><button type="button" className="button secondary" onClick={()=>fileInput.current?.click()}><Upload size={17}/>Chọn nhiều ảnh</button><input ref={fileInput} aria-label="Chọn nhiều file ảnh" className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>setFiles(Array.from(e.target.files||[]))}/><p>{files.length?files.length+' file đã chọn':'JPEG, PNG hoặc WebP. Tự tối ưu dưới 400 KB mỗi ảnh.'}</p></div><label><span><LinkIcon size={15}/> Hoặc dán nhiều link, mỗi dòng một ảnh</span><textarea aria-label="Danh sách link ảnh" rows={4} value={links} onChange={e=>setLinks(e.target.value)} placeholder={'https://…\nhttps://…'}/></label></div><button type="button" className="button primary" onClick={()=>run()}><Upload size={16}/>Nạp ảnh & tạo bản nháp</button></fieldset>:<><p className="batch-summary" role="status">{running?'Đang nạp… ':''}{done} / {jobs.length} mục đã tạo{failed?' · '+failed+' mục lỗi':''}. Mục đã tạo được lưu ngay, không mất khi đóng.</p><div className="batch-results">{jobs.map(j=><article key={j.key}><ProductVisual product={{id:j.key,name:j.label,img:j.image}} caption={false}/><div><strong>{j.label}</strong>{j.state==='done'?<><span><CheckCircle2 size={14}/>Thiếu thông tin · Chưa hiển thị</span><code>{j.id}</code><button className="text-button" type="button" disabled={running} onClick={()=>onEdit(j.id!)}>Bổ sung thông tin</button></>:j.state==='error'?<span className="error-message"><AlertCircle size={14}/>{j.error}</span>:<span><LoaderCircle size={14}/>{j.state==='running'?'Đang xử lý':'Chờ nạp'}</span>}</div></article>)}</div>{failed>0&&<button type="button" className="button secondary" disabled={running} onClick={()=>run(true)}>Thử lại {failed} mục lỗi</button>}</>}
  {error&&<p className="error-message" role="alert">{error}</p>}
 </section>;
}
