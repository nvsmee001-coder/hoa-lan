'use client';

import {useEffect,useMemo,useRef,useState} from 'react';
import QRCode from 'qrcode';
import {AlertTriangle,ArrowDown,ArrowUp,Check,CheckCircle2,Copy,Download,ExternalLink,Gift,LoaderCircle,MessageCircle,Plus,QrCode,RefreshCw,Save,Sparkles,Trash2,Upload,X} from 'lucide-react';
import {api,money} from '@/lib/client';
import {optimizePhoto,optimizeLogo} from '@/lib/client-photo';
import {phonePattern} from '@/lib/contact-validation';
import {
  voucherRegistrationStatuses,
  voucherIssuedStatuses,
  voucherDiscountKinds,
  voucherDiscountKindOrder,
  normalizeDiscountKind,
  formatBenefitSummary,
  formatOrderRange,
  normalizeDigits,
  type VoucherCustomerGroup,
  type VoucherDiscountKind,
  type VoucherEffectiveStatus,
  type VoucherEventConfig,
  type VoucherRawStatus,
  type VoucherShowcaseTier,
  type VoucherType
} from '@/lib/shared/vouchers.cjs';
import './admin-vouchers.css';

type SubTab='registrations'|'issued'|'types'|'eventPage';
type SuggestedOption={id:string;name:string;benefitSummary:string;orderRangeText:string;reason:string};
type Registration={
  id:string;code:string;status:'pending'|'approved'|'rejected';customerGroup:VoucherCustomerGroup;
  name:string;phone:string;organization:string;email:string;
  desiredAmount:number|null;desiredMinAmount:number|null;desiredMaxAmount:number|null;desiredRangeText:string;
  nearestTier?:{id:string;title:string;priceLabel:string;exact:boolean;distance:number}|null;
  budgetLabel:string;
  note:string;sourceChannel:string;sourceVoucherTypeId:string;issuedVoucherId:string|null;
  issuedVoucher:{id:string;code:string;voucherTypeName:string;programName?:string;discountKind?:VoucherDiscountKind;benefitSummary:string;orderRangeText:string;description?:string;effectiveStatus:VoucherEffectiveStatus;expiresAt:string|null}|null;
  adminNote:string;createdAt:string;updatedAt:string;suggestedTypeId:string;suggestedTypeName:string;suggestedReason:string;
  suggestedOptions?:SuggestedOption[];
  phoneHistory?:{priorRegistrations:number;priorVouchers:{id:string;code:string;voucherTypeName:string;effectiveStatus:VoucherEffectiveStatus}[]};
};
type IssuedVoucher={
  id:string;code:string;voucherTypeId:string;voucherTypeName:string;programName?:string;
  discountKind?:VoucherDiscountKind;discountKindLabel?:string;description?:string;
  registrationId:string|null;
  status:VoucherRawStatus;effectiveStatus:VoucherEffectiveStatus;customerGroup:VoucherCustomerGroup;
  customerName:string;customerPhone:string;customerOrg:string;customerEmail:string;
  desiredAmount:number|null;benefitOverride:string;benefitSummary:string;orderRangeText:string;
  adminNote:string;usedOrderCode:string;issuedAt:string;expiresAt:string|null;usedAt:string|null;
};
type VoucherOverview={
  types:VoucherType[];
  eventConfig:VoucherEventConfig;
  shopLogo?:string;
  registrations:Registration[];
  issued:IssuedVoucher[];
  counts:{types:number;activeTypes:number;pendingRegistrations:number;approvedRegistrations:number;totalRegistrations:number;unusedVouchers:number;usedVouchers:number;expiredVouchers:number;totalIssued:number};
};

function fmtDateTime(iso?:string|null){
  if(!iso)return '—';
  return new Date(iso).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
}
function fmtDateInput(iso?:string|null){
  if(!iso)return '';
  const d=new Date(iso);
  if(Number.isNaN(d.getTime()))return '';
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
}
function addDaysInput(days?:number|null){
  if(!days)return '';
  return fmtDateInput(new Date(Date.now()+days*86400000).toISOString());
}
function zaloHref(phone?:string|null){
  const digits=normalizeDigits(phone||'');
  return digits.length>=8?'https://zalo.me/'+digits:'';
}
function buildCustomerMessage(v:{code:string;customerName:string;voucherTypeName:string;programName?:string;benefitSummary:string;orderRangeText?:string;description?:string;expiresAt:string|null;brandName?:string}){
  const brand=v.brandName||'Van Orchids';
  const exp=v.expiresAt?'Hạn sử dụng đến hết ngày '+new Date(v.expiresAt).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})+'.':'';
  return [
    `Chào ${v.customerName}, ${brand} gửi bạn mã ưu đãi ${v.voucherTypeName}${v.programName?' ('+v.programName+')':''}:`,
    `- Mã voucher riêng của bạn: ${v.code}`,
    `- Mức ưu đãi: ${v.benefitSummary}`,
    v.orderRangeText?`- Điều kiện đơn hàng: ${v.orderRangeText}`:'',
    v.description?`- Thể lệ chương trình: ${v.description}`:'',
    exp?`- ${exp}`:'',
    'Bạn gửi mã này cho chuyên viên tư vấn khi đặt chậu hoa lan để được áp dụng ưu đãi nhé.'
  ].filter(Boolean).join('\n');
}

function QrCardPreview({url,filename}:{url:string;filename:string}){
  const [pngUrl,setPngUrl]=useState('');
  const [svgText,setSvgText]=useState('');

  useEffect(()=>{
    let alive=true;
    Promise.all([
      QRCode.toDataURL(url,{width:1000,margin:2,errorCorrectionLevel:'M',color:{dark:'#1b3626',light:'#ffffff'}}),
      QRCode.toString(url,{type:'svg',margin:2,errorCorrectionLevel:'M',color:{dark:'#1b3626',light:'#ffffff'}})
    ]).then(([png,svg])=>{
      if(!alive)return;
      setPngUrl(png);
      setSvgText(svg);
    }).catch(()=>{
      if(!alive)return;
      setPngUrl('');
      setSvgText('');
    });
    return()=>{alive=false;};
  },[url]);

  function downloadBlob(blob:Blob,name:string){
    const objectUrl=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=objectUrl;
    a.download=name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
  }

  function downloadPng(){
    if(!pngUrl)return;
    const a=document.createElement('a');
    a.href=pngUrl;
    a.download=filename+'.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function downloadSvg(){
    if(!svgText)return;
    downloadBlob(new Blob([svgText],{type:'image/svg+xml;charset=utf-8'}),filename+'.svg');
  }

  return (
    <div className="voucher-qr-preview-row">
      <div className="voucher-qr-img-wrap">
        {pngUrl?<img src={pngUrl} alt={'Mã QR '+url}/>:<span style={{fontSize:11,color:'#70846f'}}>Đang tạo QR…</span>}
      </div>
      <div>
        <div className="voucher-qr-url">{url}</div>
        <div className="voucher-qr-downloads">
          <button type="button" className="button secondary admin-compact" disabled={!pngUrl} onClick={downloadPng}><Download size={14}/>Tải ảnh QR (PNG 1000px)</button>
          <button type="button" className="button secondary admin-compact" disabled={!svgText} onClick={downloadSvg}><Download size={14}/>Tải vector (SVG in ấn)</button>
        </div>
      </div>
    </div>
  );
}

function VoucherImagePicker({label,value,onChange,disabled,isLogo=false}:{label:string;value:string;onChange:(url:string)=>void;disabled?:boolean;isLogo?:boolean}){
  const [uploading,setUploading]=useState(false);
  const [uploadError,setUploadError]=useState('');
  const inputRef=useRef<HTMLInputElement>(null);

  async function onFile(file?:File){
    if(!file||uploading)return;
    setUploading(true);
    setUploadError('');
    try{
      const photo=isLogo?await optimizeLogo(file,390000):await optimizePhoto(file,390000);
      const form=new FormData();
      form.append('image',photo,isLogo?'logo.png':'voucher-tier.jpg');
      const res=await fetch('/api/catalog-media',{method:'POST',body:form});
      const json=await res.json();
      if(!res.ok)throw new Error(json.error||'Chưa tải được ảnh.');
      onChange(json.url);
    }catch(err){
      setUploadError((err as Error).message);
    }finally{
      setUploading(false);
      if(inputRef.current)inputRef.current.value='';
    }
  }

  return (
    <div className="voucher-img-picker">
      <div className="voucher-img-thumb" style={isLogo?{background:'#f8faf5',padding:8}:undefined}>
        {value?<img src={value} alt={label} style={isLogo?{objectFit:'contain'}:undefined}/>:<span>{isLogo?'Chưa có logo':'Chưa có ảnh'}</span>}
      </div>
      <div>
        <div className="voucher-img-actions">
          <button type="button" className="button secondary admin-compact" disabled={disabled||uploading} onClick={()=>inputRef.current?.click()}>
            {uploading?<LoaderCircle size={14} className="spin"/>:<Upload size={14}/>}
            <span>{uploading?'Đang tối ưu…':'Tải ảnh lên'}</span>
          </button>
          {value&&(
            <button type="button" className="text-button" disabled={disabled||uploading} onClick={()=>onChange('')}>
              <X size={14}/>Bỏ ảnh
            </button>
          )}
        </div>
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="visually-hidden" onChange={e=>onFile(e.target.files?.[0])}/>
        <label style={{margin:0}}>
          {label} (tải ảnh lên hoặc dán link trực tiếp / Google Drive)
          <input value={value} maxLength={2000} disabled={disabled||uploading} placeholder="/images/voucher/… hoặc https://…" onChange={e=>onChange(e.target.value)}/>
        </label>
        {uploadError&&<p className="error-message" role="alert" style={{marginTop:6}}>{uploadError}</p>}
      </div>
    </div>
  );
}

export function AdminVouchers({onChangeCount,onLogoChange}:{onChangeCount?:(pending:number)=>void;onLogoChange?:(logo:string)=>void}){
  const [subTab,setSubTab]=useState<SubTab>('registrations');
  const [data,setData]=useState<VoucherOverview|null>(null);
  const [eventDraft,setEventDraft]=useState<VoucherEventConfig|null>(null);
  const [logoDraft,setLogoDraft]=useState<string>('');
  const [loading,setLoading]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [copiedKey,setCopiedKey]=useState('');

  // Filters
  const [regSearch,setRegSearch]=useState('');
  const [regStatus,setRegStatus]=useState('pending');
  const [issuedSearch,setIssuedSearch]=useState('');
  const [issuedStatus,setIssuedStatus]=useState('all');
  const [typeSearch,setTypeSearch]=useState('');

  // Selected records
  const [selectedRegId,setSelectedRegId]=useState<string|null>(null);
  const [justApproved,setJustApproved]=useState<IssuedVoucher|null>(null);
  const [selectedIssuedId,setSelectedIssuedId]=useState<string|null>(null);
  const [directIssueMode,setDirectIssueMode]=useState(false);
  const [editingType,setEditingType]=useState<VoucherType|null>(null);
  const [isNewType,setIsNewType]=useState(false);
  const [confirmDeleteType,setConfirmDeleteType]=useState(false);
  const [qrSource,setQrSource]=useState('thiep-in');

  // Approval form state
  const [issueTypeId,setIssueTypeId]=useState('');
  const [issueBenefitOverride,setIssueBenefitOverride]=useState('');
  const [issueExpiresAt,setIssueExpiresAt]=useState('');
  const [issueCustomCode,setIssueCustomCode]=useState('');
  const [issueAdminNote,setIssueAdminNote]=useState('');

  // Direct issue form state
  const [directName,setDirectName]=useState('');
  const [directPhone,setDirectPhone]=useState('');
  const [directOrg,setDirectOrg]=useState('');
  const [directEmail,setDirectEmail]=useState('');

  // Edit issued voucher state
  const [editCustomerName,setEditCustomerName]=useState('');
  const [editCustomerPhone,setEditCustomerPhone]=useState('');
  const [editCustomerOrg,setEditCustomerOrg]=useState('');
  const [editCustomerEmail,setEditCustomerEmail]=useState('');
  const [editIssuedStatus,setEditIssuedStatus]=useState<VoucherRawStatus>('unused');
  const [editIssuedOrderCode,setEditIssuedOrderCode]=useState('');
  const [editIssuedBenefit,setEditIssuedBenefit]=useState('');
  const [editIssuedExpires,setEditIssuedExpires]=useState('');
  const [editIssuedNote,setEditIssuedNote]=useState('');

  async function load(params?:{rs?:string;rq?:string;is?:string;iq?:string;syncEvent?:boolean}){
    setLoading(true);
    setError('');
    try{
      const sp=new URLSearchParams();
      sp.set('regStatus',params?.rs??regStatus);
      if((params?.rq??regSearch).trim())sp.set('regSearch',(params?.rq??regSearch).trim());
      sp.set('issuedStatus',params?.is??issuedStatus);
      if((params?.iq??issuedSearch).trim())sp.set('issuedSearch',(params?.iq??issuedSearch).trim());
      const next=await api<VoucherOverview>('admin/vouchers?'+sp.toString());
      setData(next);
      if(!eventDraft||params?.syncEvent){
        setEventDraft(JSON.parse(JSON.stringify(next.eventConfig)));
        setLogoDraft(next.shopLogo||'');
      }
      onChangeCount?.(next.counts.pendingRegistrations);
      return next;
    }catch(err){
      setError((err as Error).message);
      return null;
    }finally{
      setLoading(false);
    }
  }

  useEffect(()=>{
    const t=setTimeout(()=>{load();},180);
    return()=>clearTimeout(t);
  },[regStatus,regSearch,issuedStatus,issuedSearch]);

  const brandName=data?.eventConfig?.brandName||'Van Orchids';
  const activeTypes=useMemo(()=>(data?.types||[]).filter(t=>t.active),[data]);
  const selectedReg=useMemo(()=>data?.registrations.find(r=>r.id===selectedRegId)||null,[data,selectedRegId]);
  const selectedIssued=useMemo(()=>data?.issued.find(v=>v.id===selectedIssuedId)||null,[data,selectedIssuedId]);
  const filteredTypes=useMemo(()=>{
    const q=typeSearch.trim().toLowerCase();
    return (data?.types||[]).filter(t=>!q||t.name.toLowerCase().includes(q)||t.id.toLowerCase().includes(q));
  },[data,typeSearch]);

  const directPhonePrior=useMemo(()=>{
    const key=normalizeDigits(directPhone);
    if(key.length<8)return [];
    return (data?.issued||[]).filter(v=>normalizeDigits(v.customerPhone)===key).slice(0,5);
  },[data,directPhone]);

  function selectRegistration(reg:Registration){
    setJustApproved(null);
    setSelectedRegId(reg.id);
    setError('');
    setMessage('');
    const chosenId=reg.suggestedTypeId||activeTypes[0]?.id||data?.types[0]?.id||'';
    const chosenType=data?.types.find(t=>t.id===chosenId);
    setIssueTypeId(chosenId);
    setIssueBenefitOverride('');
    setIssueExpiresAt(addDaysInput(chosenType?.validDays));
    setIssueCustomCode('');
    setIssueAdminNote(reg.adminNote||'');
  }

  function selectIssued(v:IssuedVoucher){
    setDirectIssueMode(false);
    setSelectedIssuedId(v.id);
    setEditCustomerName(v.customerName||'');
    setEditCustomerPhone(v.customerPhone||'');
    setEditCustomerOrg(v.customerOrg||'');
    setEditCustomerEmail(v.customerEmail||'');
    setEditIssuedStatus(v.status);
    setEditIssuedOrderCode(v.usedOrderCode||'');
    setEditIssuedBenefit(v.benefitOverride||'');
    setEditIssuedExpires(fmtDateInput(v.expiresAt));
    setEditIssuedNote(v.adminNote||'');
    setError('');
    setMessage('');
  }

  function openDirectIssue(){
    setDirectIssueMode(true);
    setSelectedIssuedId(null);
    const first=activeTypes[0]||data?.types[0];
    setIssueTypeId(first?.id||'');
    setIssueExpiresAt(addDaysInput(first?.validDays));
    setIssueBenefitOverride('');
    setIssueCustomCode('');
    setIssueAdminNote('');
    setDirectName('');
    setDirectPhone('');
    setDirectOrg('');
    setDirectEmail('');
    setError('');
    setMessage('');
  }

  function openNewType(){
    setIsNewType(true);
    setConfirmDeleteType(false);
    setEditingType({
      id:'vc_'+Date.now().toString(36),
      name:'',
      programName:'',
      codePrefix:'VO',
      customerGroups:['individual'],
      discountKind:'fixed',
      benefitLabel:'Giảm trực tiếp',
      discountMin:100000,
      discountMax:300000,
      percentMin:10,
      percentMax:10,
      maxDiscountAmount:null,
      comboBenefit:'',
      extraNote:'',
      minOrderAmount:1000000,
      maxOrderAmount:null,
      validDays:30,
      description:'',
      active:true,
      sortOrder:(data?.types.length||0)+1
    });
    setError('');
    setMessage('');
  }

  function copyText(key:string,text:string){
    navigator.clipboard?.writeText(text).then(()=>{
      setCopiedKey(key);
      setTimeout(()=>setCopiedKey(k=>k===key?'':k),2500);
    },()=>setError('Trình duyệt chặn sao chép tự động; bạn hãy bôi đen và copy thủ công.'));
  }

  async function approveRegistration(e:React.FormEvent){
    e.preventDefault();
    if(!selectedReg||busy)return;
    setBusy(true);setError('');setMessage('');
    try{
      const issued=await api<IssuedVoucher>('admin/vouchers/issue','POST',{
        registrationId:selectedReg.id,
        voucherTypeId:issueTypeId,
        benefitOverride:issueBenefitOverride.trim(),
        expiresAt:issueExpiresAt||null,
        customCode:issueCustomCode.trim(),
        adminNote:issueAdminNote.trim()
      });
      setMessage('Đã cấp mã voucher '+issued.code+' cho '+issued.customerName+'.');
      setJustApproved(issued);
      await load();
    }catch(err){
      setError((err as Error).message);
    }finally{
      setBusy(false);
    }
  }

  async function rejectRegistration(){
    if(!selectedReg||busy)return;
    if(!confirm('Đánh dấu không duyệt đăng ký '+selectedReg.code+' của '+selectedReg.name+'?'))return;
    setBusy(true);setError('');setMessage('');
    try{
      await api('admin/vouchers/registrations/'+selectedReg.id+'/reject','POST',{adminNote:issueAdminNote.trim()});
      setMessage('Đã chuyển đăng ký '+selectedReg.code+' sang trạng thái không duyệt.');
      setSelectedRegId(null);
      await load();
    }catch(err){
      setError((err as Error).message);
    }finally{
      setBusy(false);
    }
  }

  async function submitDirectIssue(e:React.FormEvent){
    e.preventDefault();
    if(busy)return;
    setBusy(true);setError('');setMessage('');
    try{
      const issued=await api<IssuedVoucher>('admin/vouchers/issue','POST',{
        voucherTypeId:issueTypeId,
        customerGroup:'individual',
        customerName:directName.trim(),
        customerPhone:directPhone.trim(),
        customerOrg:directOrg.trim(),
        customerEmail:directEmail.trim(),
        benefitOverride:issueBenefitOverride.trim(),
        expiresAt:issueExpiresAt||null,
        customCode:issueCustomCode.trim(),
        adminNote:issueAdminNote.trim()
      });
      setMessage('Đã cấp trực tiếp mã voucher '+issued.code+' cho '+issued.customerName+'.');
      setDirectIssueMode(false);
      await load();
      selectIssued(issued);
    }catch(err){
      setError((err as Error).message);
    }finally{
      setBusy(false);
    }
  }

  async function quickSetIssuedStatus(nextStatus:VoucherRawStatus){
    if(!selectedIssued||busy)return;
    const label=nextStatus==='used'?'Đánh dấu ĐÃ SỬ DỤNG':'Thu hồi hiệu lực';
    if(!confirm(`${label} cho mã ${selectedIssued.code} (${selectedIssued.customerName})?`))return;
    setBusy(true);setError('');setMessage('');
    try{
      const updated=await api<IssuedVoucher>('admin/vouchers/issued/'+selectedIssued.id,'PUT',{
        status:nextStatus,
        usedOrderCode:editIssuedOrderCode.trim()
      });
      setMessage('Đã cập nhật trạng thái mã '+updated.code+'.');
      await load();
      selectIssued(updated);
    }catch(err){
      setError((err as Error).message);
    }finally{
      setBusy(false);
    }
  }

  async function saveIssuedUpdate(e:React.FormEvent){
    e.preventDefault();
    if(!selectedIssued||busy)return;
    setBusy(true);setError('');setMessage('');
    try{
      const updated=await api<IssuedVoucher>('admin/vouchers/issued/'+selectedIssued.id,'PUT',{
        status:editIssuedStatus,
        customerName:editCustomerName.trim(),
        customerPhone:editCustomerPhone.trim(),
        customerOrg:editCustomerOrg.trim(),
        customerEmail:editCustomerEmail.trim(),
        usedOrderCode:editIssuedOrderCode.trim(),
        benefitOverride:editIssuedBenefit.trim(),
        expiresAt:editIssuedExpires||null,
        adminNote:editIssuedNote.trim()
      });
      setMessage('Đã cập nhật mã '+updated.code+'.');
      await load();
      selectIssued(updated);
    }catch(err){
      setError((err as Error).message);
    }finally{
      setBusy(false);
    }
  }

  async function saveType(e:React.FormEvent){
    e.preventDefault();
    if(!editingType||busy)return;
    setBusy(true);setError('');setMessage('');
    try{
      const saved=await api<VoucherType>('admin/vouchers/types','PUT',{...editingType,customerGroups:['individual','organization','partner']});
      setIsNewType(false);
      setConfirmDeleteType(false);
      setEditingType(saved);
      setMessage('Đã lưu loại voucher “'+saved.name+'”.');
      await load();
    }catch(err){
      setError((err as Error).message);
    }finally{
      setBusy(false);
    }
  }

  async function removeType(){
    if(!editingType||busy)return;
    setBusy(true);setError('');setMessage('');
    try{
      await api('admin/vouchers/types/'+encodeURIComponent(editingType.id),'DELETE');
      setMessage('Đã xóa loại voucher “'+editingType.name+'”. Các mã đã cấp trước đó vẫn giữ nguyên thông tin.');
      setEditingType(null);
      setConfirmDeleteType(false);
      await load();
    }catch(err){
      setError((err as Error).message);
    }finally{
      setBusy(false);
    }
  }

  function updateTier(index:number,patch:Partial<VoucherShowcaseTier>){
    if(!eventDraft)return;
    setEventDraft({...eventDraft,tiers:eventDraft.tiers.map((t,i)=>i===index?{...t,...patch}:t)});
  }
  function moveTier(index:number,dir:-1|1){
    if(!eventDraft)return;
    const nextIdx=index+dir;
    if(nextIdx<0||nextIdx>=eventDraft.tiers.length)return;
    const list=[...eventDraft.tiers];
    const tmp=list[index];
    list[index]=list[nextIdx];
    list[nextIdx]=tmp;
    setEventDraft({...eventDraft,tiers:list});
  }
  function addTier(){
    if(!eventDraft||eventDraft.tiers.length>=12)return;
    setEventDraft({
      ...eventDraft,
      tiers:[...eventDraft.tiers,{
        id:'tier_'+Date.now().toString(36),
        title:'',
        priceLabel:'',
        minAmount:1500000,
        maxAmount:3000000,
        amount:2250000,
        orchidSummary:'',
        img:'',
        active:true
      }]
    });
  }
  function removeTier(index:number){
    if(!eventDraft||eventDraft.tiers.length<=1)return;
    setEventDraft({...eventDraft,tiers:eventDraft.tiers.filter((_,i)=>i!==index)});
  }

  async function saveEventConfig(e:React.FormEvent){
    e.preventDefault();
    if(!eventDraft||busy)return;
    setBusy(true);setError('');setMessage('');
    try{
      const saved=await api<VoucherEventConfig>('admin/vouchers/event-config','PUT',{...eventDraft,shopLogo:logoDraft});
      setEventDraft(saved);
      onLogoChange?.(logoDraft);
      setMessage('Đã cập nhật trang /event/voucher, logo thương hiệu và các cấp độ chậu lan.');
      await load({syncEvent:true});
    }catch(err){
      setError((err as Error).message);
    }finally{
      setBusy(false);
    }
  }

  const origin=typeof window!=='undefined'?window.location.origin:'https://dathoa.smee.vn';
  const qrUrl=editingType&&!isNewType
    ? `${origin}/event/voucher?type=${encodeURIComponent(editingType.id)}${qrSource.trim()?'&src='+encodeURIComponent(qrSource.trim()):''}`
    : `${origin}/event/voucher`;
  const qrFilename=editingType&&!isNewType
    ? `qr-${editingType.id}${qrSource.trim()?'-'+qrSource.trim().replace(/[^a-zA-Z0-9_-]/g,''):''}`
    : 'qr-event-voucher';

  return (
    <div>
      <nav className="voucher-admin-subtabs" aria-label="Khu vực quản lý voucher">
        <button type="button" className={subTab==='registrations'?'active':''} onClick={()=>{setSubTab('registrations');setError('');setMessage('');}}>
          <span>Đăng ký chờ cấp</span>
          <b>{data?.counts.pendingRegistrations??0}</b>
        </button>
        <button type="button" className={subTab==='issued'?'active':''} onClick={()=>{setSubTab('issued');setError('');setMessage('');}}>
          <span>Mã voucher đã cấp</span>
          <b>{data?.counts.totalIssued??0}</b>
        </button>
        <button type="button" className={subTab==='types'?'active':''} onClick={()=>{setSubTab('types');setError('');setMessage('');}}>
          <span>Loại voucher & link QR</span>
          <b>{data?.counts.types??0}</b>
        </button>
        <button type="button" className={subTab==='eventPage'?'active':''} onClick={()=>{setSubTab('eventPage');setError('');setMessage('');}}>
          <span>Trang /event/voucher</span>
          <b>{eventDraft?.tiers.filter(t=>t.active).length??data?.eventConfig?.tiers.filter(t=>t.active).length??0}</b>
        </button>
      </nav>

      {error&&<p className="error-message" role="alert">{error}</p>}
      {message&&<p className="admin-message" role="status"><CheckCircle2 size={15}/>{message}</p>}

      {subTab==='registrations'&&(
        <>
          <div className="admin-actions commerce-toolbar">
            <input aria-label="Tìm đăng ký voucher" placeholder="Tìm tên, SĐT, công ty, email, mã đăng ký, nguồn QR…" value={regSearch} onChange={e=>setRegSearch(e.target.value)}/>
            <select aria-label="Lọc trạng thái đăng ký" value={regStatus} onChange={e=>setRegStatus(e.target.value)}>
              <option value="pending">Chờ duyệt cấp mã</option>
              <option value="approved">Đã cấp mã</option>
              <option value="rejected">Không duyệt</option>
              <option value="all">Tất cả đăng ký</option>
            </select>
            <button type="button" className="button secondary admin-compact" disabled={loading} onClick={()=>load()}><RefreshCw size={15}/>Tải lại</button>
          </div>

          <div className="admin-grid">
            <div className="admin-list-pane">
              <div className="admin-list-caption">
                <strong>{data?.registrations.length||0} đăng ký</strong>
                <span>{loading?'Đang tải…':'Từ trang /event/voucher'}</span>
              </div>
              <div className="admin-list">
                {(data?.registrations||[]).map(r=>(
                  <button type="button" key={r.id} className={selectedRegId===r.id?'active':''} onClick={()=>selectRegistration(r)}>
                    <div className="voucher-admin-list-row">
                      <div>
                        <strong>{r.name} · {r.phone}</strong>
                        {r.organization&&<small>{r.organization}</small>}
                        <small>Nhu cầu: {r.desiredRangeText||(r.desiredAmount!=null?money(r.desiredAmount):r.budgetLabel)} · Nguồn: {r.sourceChannel}</small>
                        {!!r.phoneHistory?.priorVouchers.length&&<small style={{color:'#8a5a08',fontWeight:600}}>Đã từng nhận {r.phoneHistory.priorVouchers.length} mã voucher</small>}
                        {r.issuedVoucher&&<small className="voucher-code-mono">{r.issuedVoucher.code}</small>}
                      </div>
                      <span className={'voucher-status-pill '+r.status}>{voucherRegistrationStatuses[r.status]}</span>
                    </div>
                  </button>
                ))}
                {!loading&&!data?.registrations.length&&<div className="admin-empty">Chưa có đăng ký nhận voucher phù hợp.</div>}
              </div>
            </div>

            {justApproved&&(!selectedReg||selectedReg.id===justApproved.registrationId)?(
              <div className="admin-panel">
                <h2 style={{marginTop:0}}>Đã cấp mã voucher thành công</h2>
                <div className="voucher-code-hero">
                  <div>
                    <small>{justApproved.voucherTypeName}</small>
                    <strong>{justApproved.code}</strong>
                    <small>{justApproved.benefitSummary} · {justApproved.orderRangeText}</small>
                  </div>
                  <div className="voucher-code-actions">
                    <span className={'voucher-status-pill '+justApproved.effectiveStatus}>{voucherIssuedStatuses[justApproved.effectiveStatus]}</span>
                    <button type="button" className="button primary admin-compact" onClick={()=>copyText('just-msg',buildCustomerMessage({...justApproved,brandName}))}>
                      {copiedKey==='just-msg'?<><Check size={14}/>Đã copy tin nhắn</>:<><Copy size={14}/>Copy tin nhắn gửi khách</>}
                    </button>
                    {zaloHref(justApproved.customerPhone)&&(
                      <a className="button secondary admin-compact" href={zaloHref(justApproved.customerPhone)} target="_blank" rel="noreferrer">
                        <MessageCircle size={14}/>Mở Zalo khách
                      </a>
                    )}
                  </div>
                </div>
                <dl className="voucher-detail-dl">
                  <div><dt>Khách hàng</dt><dd>{justApproved.customerName} · {justApproved.customerPhone}</dd></div>
                  {justApproved.customerOrg&&<div><dt>Đơn vị / công ty</dt><dd>{justApproved.customerOrg}</dd></div>}
                  {justApproved.customerEmail&&<div><dt>Email</dt><dd>{justApproved.customerEmail}</dd></div>}
                  <div><dt>Hạn sử dụng</dt><dd>{justApproved.expiresAt?fmtDateTime(justApproved.expiresAt):'Không giới hạn'}</dd></div>
                </dl>
                <div className="voucher-inline-actions">
                  <button type="button" className="button secondary" onClick={()=>{setSubTab('issued');selectIssued(justApproved);}}>Xem chi tiết mã trong tab Mã đã cấp</button>
                  <button type="button" className="button secondary" onClick={()=>{setJustApproved(null);setSelectedRegId(null);}}>Duyệt hồ sơ tiếp theo</button>
                </div>
              </div>
            ):selectedReg?(
              <div className="admin-panel">
                <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap',marginBottom:12}}>
                  <h2 style={{margin:0}}>Hồ sơ {selectedReg.code}</h2>
                  <span className={'voucher-status-pill '+selectedReg.status}>{voucherRegistrationStatuses[selectedReg.status]}</span>
                </div>

                {((selectedReg.phoneHistory?.priorVouchers.length||0)>0||(selectedReg.phoneHistory?.priorRegistrations||0)>0)&&(
                  <div className="voucher-dup-alert" role="status">
                    <AlertTriangle size={16} style={{flexShrink:0,marginTop:2}}/>
                    <div>
                      <strong>Lịch sử trùng số điện thoại {selectedReg.phone}</strong>
                      {selectedReg.phoneHistory!.priorVouchers.length>0&&(
                        <div>Đã từng được cấp: {selectedReg.phoneHistory!.priorVouchers.map(v=>`${v.code} (${voucherIssuedStatuses[v.effectiveStatus]})`).join(', ')}.</div>
                      )}
                      {selectedReg.phoneHistory!.priorRegistrations>0&&(
                        <div>Có thêm {selectedReg.phoneHistory!.priorRegistrations} lượt đăng ký khác từ SĐT này.</div>
                      )}
                    </div>
                  </div>
                )}

                <dl className="voucher-detail-dl">
                  <div><dt>Người liên hệ</dt><dd>{selectedReg.name}</dd></div>
                  <div><dt>Số điện thoại / Zalo</dt><dd>{selectedReg.phone}</dd></div>
                  {selectedReg.organization&&<div><dt>Đơn vị / công ty</dt><dd>{selectedReg.organization}</dd></div>}
                  {selectedReg.email&&<div><dt>Email</dt><dd>{selectedReg.email}</dd></div>}
                  <div>
                    <dt>Nhu cầu dự kiến</dt>
                    <dd>
                      {selectedReg.desiredRangeText||(selectedReg.desiredAmount!=null?money(selectedReg.desiredAmount):'—')}
                      {selectedReg.budgetLabel&&selectedReg.budgetLabel!==selectedReg.desiredRangeText?' · '+selectedReg.budgetLabel:''}
                      {selectedReg.nearestTier&&!selectedReg.budgetLabel?.includes(selectedReg.nearestTier.priceLabel)?` · ${selectedReg.nearestTier.exact?'Thuộc tầm':'Gần tầm'} ${selectedReg.nearestTier.priceLabel}`:''}
                    </dd>
                  </div>
                  {selectedReg.note&&<div><dt>Ghi chú khách</dt><dd>{selectedReg.note}</dd></div>}
                  <div><dt>Nguồn quét QR</dt><dd>{selectedReg.sourceChannel}{selectedReg.sourceVoucherTypeId?' · '+selectedReg.sourceVoucherTypeId:''}</dd></div>
                  <div><dt>Thời gian đăng ký</dt><dd>{fmtDateTime(selectedReg.createdAt)}</dd></div>
                </dl>

                {selectedReg.status==='approved'&&selectedReg.issuedVoucher?(
                  <div>
                    <div className="voucher-code-hero">
                      <div>
                        <small>Mã voucher riêng đã cấp cho khách</small>
                        <strong>{selectedReg.issuedVoucher.code}</strong>
                        <small>{selectedReg.issuedVoucher.voucherTypeName} · {selectedReg.issuedVoucher.benefitSummary}</small>
                      </div>
                      <div className="voucher-code-actions">
                        <span className={'voucher-status-pill '+selectedReg.issuedVoucher.effectiveStatus}>{voucherIssuedStatuses[selectedReg.issuedVoucher.effectiveStatus]}</span>
                        <button type="button" className="button primary admin-compact" onClick={()=>copyText('reg-msg',buildCustomerMessage({code:selectedReg.issuedVoucher!.code,customerName:selectedReg.name,voucherTypeName:selectedReg.issuedVoucher!.voucherTypeName,programName:selectedReg.issuedVoucher!.programName,benefitSummary:selectedReg.issuedVoucher!.benefitSummary,orderRangeText:selectedReg.issuedVoucher!.orderRangeText,description:selectedReg.issuedVoucher!.description,expiresAt:selectedReg.issuedVoucher!.expiresAt,brandName}))}>
                          {copiedKey==='reg-msg'?<><Check size={14}/>Đã copy tin nhắn</>:<><Copy size={14}/>Copy tin nhắn gửi khách</>}
                        </button>
                        {zaloHref(selectedReg.phone)&&(
                          <a className="button secondary admin-compact" href={zaloHref(selectedReg.phone)} target="_blank" rel="noreferrer">
                            <MessageCircle size={14}/>Mở Zalo khách
                          </a>
                        )}
                      </div>
                    </div>
                    <button type="button" className="button secondary" onClick={()=>{const found=data?.issued.find(v=>v.id===selectedReg.issuedVoucher?.id);setSubTab('issued');if(found)selectIssued(found);}}>Xem chi tiết mã trong tab Mã đã cấp</button>
                  </div>
                ):(
                  <form onSubmit={approveRegistration}>
                    <fieldset className="admin-form-fields" disabled={busy}>
                      {(selectedReg.suggestedOptions?.length||0)>0&&(
                        <div className="voucher-suggest-box">
                          <div>
                            <small><Sparkles size={12} style={{verticalAlign:'-2px',marginRight:4}}/>Gợi ý khớp tầm tiền đăng ký (chạm để chọn nhanh)</small>
                            <strong>{selectedReg.suggestedTypeName}</strong>
                            <span>{selectedReg.suggestedReason}</span>
                          </div>
                          <div className="voucher-suggest-chips">
                            {selectedReg.suggestedOptions!.map(opt=>(
                              <button
                                key={opt.id}
                                type="button"
                                className={'voucher-suggest-chip'+(issueTypeId===opt.id?' active':'')}
                                onClick={()=>{
                                  setIssueTypeId(opt.id);
                                  const vt=data?.types.find(t=>t.id===opt.id);
                                  setIssueExpiresAt(addDaysInput(vt?.validDays));
                                }}
                              >
                                {opt.name} · {opt.benefitSummary}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <label>
                        Loại voucher duyệt cấp (admin toàn quyền chọn loại phù hợp)
                        <select value={issueTypeId} required onChange={e=>{
                          const id=e.target.value;
                          setIssueTypeId(id);
                          const vt=data?.types.find(t=>t.id===id);
                          setIssueExpiresAt(addDaysInput(vt?.validDays));
                        }}>
                          {(data?.types||[]).map(t=>(
                            <option key={t.id} value={t.id}>
                              {t.name}{t.id===selectedReg.suggestedTypeId?' (Đề xuất)':''}{!t.active?' (Đang ẩn)':''} — {formatBenefitSummary(t)}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="field-grid">
                        <label>
                          Mức ưu đãi cụ thể (để trống = dùng khung mặc định)
                          <input value={issueBenefitOverride} maxLength={160} placeholder="VD: Giảm trực tiếp 800.000 đ" onChange={e=>setIssueBenefitOverride(e.target.value)}/>
                        </label>
                        <label>
                          Hạn sử dụng (để trống = không giới hạn)
                          <input type="date" value={issueExpiresAt} onChange={e=>setIssueExpiresAt(e.target.value)}/>
                        </label>
                      </div>

                      <div className="field-grid">
                        <label>
                          Mã voucher tùy chỉnh (để trống = tự sinh mã riêng)
                          <input value={issueCustomCode} maxLength={32} placeholder="VD: VO-DN-CUSTOM01" onChange={e=>setIssueCustomCode(e.target.value.toUpperCase())}/>
                        </label>
                        <label>
                          Ghi chú nội bộ
                          <input value={issueAdminNote} maxLength={1000} placeholder="Ghi chú duyệt / thỏa thuận với khách" onChange={e=>setIssueAdminNote(e.target.value)}/>
                        </label>
                      </div>

                      <div className="voucher-inline-actions">
                        <button type="submit" className="button primary" disabled={busy||!issueTypeId}><Gift size={16}/>{busy?'Đang cấp mã…':'Duyệt & cấp mã voucher'}</button>
                        {selectedReg.status==='pending'&&<button type="button" className="voucher-danger-btn" disabled={busy} onClick={rejectRegistration}>Không duyệt</button>}
                      </div>
                    </fieldset>
                  </form>
                )}
              </div>
            ):(
              <div className="admin-panel">
                <h2>Chọn một đăng ký để duyệt cấp voucher</h2>
                <p className="admin-note">Hệ thống tự gợi ý các loại voucher khớp tầm tiền khách đăng ký và cảnh báo nếu SĐT đã từng nhận mã trước đó. Bạn luôn chủ động chọn hạng ưu đãi, mức giảm cụ thể và hạn sử dụng trước khi cấp mã riêng.</p>
              </div>
            )}
          </div>
        </>
      )}

      {subTab==='issued'&&(
        <>
          <div className="admin-actions commerce-toolbar">
            <input aria-label="Tìm mã voucher đã cấp" placeholder="Tìm theo mã voucher, tên khách, SĐT, công ty…" value={issuedSearch} onChange={e=>setIssuedSearch(e.target.value)}/>
            <select aria-label="Lọc tình trạng mã" value={issuedStatus} onChange={e=>setIssuedStatus(e.target.value)}>
              <option value="all">Mọi tình trạng ({data?.counts.totalIssued??0})</option>
              <option value="unused">Chưa sử dụng ({data?.counts.unusedVouchers??0})</option>
              <option value="used">Đã sử dụng ({data?.counts.usedVouchers??0})</option>
              <option value="expired">Hết hiệu lực ({data?.counts.expiredVouchers??0})</option>
            </select>
            <button type="button" className="button secondary admin-compact" disabled={loading} onClick={()=>load()}><RefreshCw size={15}/>Tải lại</button>
            <button type="button" className="button primary admin-compact" onClick={openDirectIssue}><Plus size={15}/>Cấp mã trực tiếp</button>
          </div>

          <div className="admin-grid">
            <div className="admin-list-pane">
              <div className="admin-list-caption">
                <strong>{data?.issued.length||0} mã voucher</strong>
                <span>Sale tra cứu chỉ đọc trên hoalan</span>
              </div>
              <div className="admin-list">
                {(data?.issued||[]).map(v=>(
                  <button type="button" key={v.id} className={selectedIssuedId===v.id?'active':''} onClick={()=>selectIssued(v)}>
                    <div className="voucher-admin-list-row">
                      <div>
                        <strong className="voucher-code-mono">{v.code}</strong>
                        <small>{v.customerName} · {v.customerPhone}{v.customerOrg?' · '+v.customerOrg:''}</small>
                        <small>{v.voucherTypeName} · {v.benefitSummary}</small>
                      </div>
                      <span className={'voucher-status-pill '+v.effectiveStatus}>{voucherIssuedStatuses[v.effectiveStatus]}</span>
                    </div>
                  </button>
                ))}
                {!loading&&!data?.issued.length&&<div className="admin-empty">Chưa có mã voucher nào phù hợp bộ lọc.</div>}
              </div>
            </div>

            {directIssueMode?(
              <form className="admin-panel" onSubmit={submitDirectIssue}>
                <fieldset className="admin-form-fields" disabled={busy}>
                  <h2>Cấp mã voucher trực tiếp</h2>
                  <p className="admin-note">Dùng khi cần tạo ngay mã voucher riêng cho khách liên hệ qua Zalo / cửa hàng mà không cần qua form quét QR.</p>
                  {directPhonePrior.length>0&&(
                    <div className="voucher-dup-alert" role="status">
                      <AlertTriangle size={16} style={{flexShrink:0,marginTop:2}}/>
                      <div>
                        <strong>SĐT này đã có {directPhonePrior.length} mã voucher trước đó</strong>
                        <div>{directPhonePrior.map(v=>`${v.code} (${voucherIssuedStatuses[v.effectiveStatus]})`).join(', ')}</div>
                      </div>
                    </div>
                  )}
                  <div className="field-grid">
                    <label>Tên khách hàng<input required maxLength={150} value={directName} onChange={e=>setDirectName(e.target.value)}/></label>
                    <label>Số điện thoại<input required type="tel" pattern={phonePattern} maxLength={30} value={directPhone} onChange={e=>setDirectPhone(e.target.value)}/></label>
                  </div>
                  <div className="field-grid">
                    <label>Đơn vị / công ty (tùy chọn)<input maxLength={200} value={directOrg} onChange={e=>setDirectOrg(e.target.value)}/></label>
                    <label>Email (tùy chọn)<input type="email" maxLength={254} value={directEmail} onChange={e=>setDirectEmail(e.target.value)}/></label>
                  </div>
                  <label>Loại voucher<select required value={issueTypeId} onChange={e=>{const id=e.target.value;setIssueTypeId(id);const vt=data?.types.find(t=>t.id===id);setIssueExpiresAt(addDaysInput(vt?.validDays));}}>{(data?.types||[]).map(t=><option key={t.id} value={t.id}>{t.name} — {formatBenefitSummary(t)}</option>)}</select></label>
                  <div className="field-grid">
                    <label>Mức ưu đãi cụ thể (tùy chọn)<input maxLength={160} placeholder="Để trống dùng mức mặc định" value={issueBenefitOverride} onChange={e=>setIssueBenefitOverride(e.target.value)}/></label>
                    <label>Hạn sử dụng<input type="date" value={issueExpiresAt} onChange={e=>setIssueExpiresAt(e.target.value)}/></label>
                  </div>
                  <div className="field-grid">
                    <label>Mã tùy chỉnh (để trống = tự sinh)<input maxLength={32} value={issueCustomCode} onChange={e=>setIssueCustomCode(e.target.value.toUpperCase())}/></label>
                    <label>Ghi chú nội bộ<input maxLength={1000} value={issueAdminNote} onChange={e=>setIssueAdminNote(e.target.value)}/></label>
                  </div>
                  <div className="voucher-inline-actions">
                    <button type="submit" className="button primary" disabled={busy}><Gift size={16}/>{busy?'Đang tạo mã…':'Tạo và cấp mã voucher'}</button>
                    <button type="button" className="button secondary" onClick={()=>setDirectIssueMode(false)}>Hủy</button>
                  </div>
                </fieldset>
              </form>
            ):selectedIssued?(
              <div className="admin-panel">
                <div className="voucher-code-hero">
                  <div>
                    <small>{selectedIssued.voucherTypeName}{selectedIssued.programName?' · '+selectedIssued.programName:''}{selectedIssued.discountKindLabel?' · '+selectedIssued.discountKindLabel:''}</small>
                    <strong>{selectedIssued.code}</strong>
                    <small>{selectedIssued.benefitSummary} · {selectedIssued.orderRangeText}</small>
                  </div>
                  <div className="voucher-code-actions">
                    <span className={'voucher-status-pill '+selectedIssued.effectiveStatus}>{voucherIssuedStatuses[selectedIssued.effectiveStatus]}</span>
                    <button type="button" className="button secondary admin-compact" onClick={()=>copyText('code-'+selectedIssued.id,selectedIssued.code)}>
                      {copiedKey==='code-'+selectedIssued.id?<><Check size={14}/>Đã copy mã</>:<><Copy size={14}/>Copy mã</>}
                    </button>
                    <button type="button" className="button primary admin-compact" onClick={()=>copyText('msg-'+selectedIssued.id,buildCustomerMessage({...selectedIssued,brandName}))}>
                      {copiedKey==='msg-'+selectedIssued.id?<><Check size={14}/>Đã copy tin nhắn</>:<><Copy size={14}/>Copy tin nhắn gửi khách</>}
                    </button>
                    {zaloHref(selectedIssued.customerPhone)&&(
                      <a className="button secondary admin-compact" href={zaloHref(selectedIssued.customerPhone)} target="_blank" rel="noreferrer">
                        <MessageCircle size={14}/>Mở Zalo khách
                      </a>
                    )}
                  </div>
                </div>

                {selectedIssued.effectiveStatus==='unused'&&(
                  <div className="voucher-quick-bar">
                    <button type="button" className="button primary admin-compact" disabled={busy} onClick={()=>quickSetIssuedStatus('used')}>
                      <CheckCircle2 size={15}/>Đánh dấu đã sử dụng
                    </button>
                    <button type="button" className="voucher-danger-btn" style={{minHeight:36,padding:'6px 12px'}} disabled={busy} onClick={()=>quickSetIssuedStatus('revoked')}>
                      Thu hồi hiệu lực
                    </button>
                  </div>
                )}

                <dl className="voucher-detail-dl">
                  {selectedIssued.programName&&<div><dt>Chương trình</dt><dd>{selectedIssued.programName}</dd></div>}
                  {selectedIssued.description&&<div><dt>Thể lệ áp dụng</dt><dd>{selectedIssued.description}</dd></div>}
                  <div><dt>Ngày cấp</dt><dd>{fmtDateTime(selectedIssued.issuedAt)}</dd></div>
                  <div><dt>Hạn sử dụng</dt><dd>{selectedIssued.expiresAt?fmtDateTime(selectedIssued.expiresAt):'Không giới hạn'}</dd></div>
                  {selectedIssued.usedAt&&<div><dt>Thời điểm sử dụng</dt><dd>{fmtDateTime(selectedIssued.usedAt)}</dd></div>}
                </dl>

                <form onSubmit={saveIssuedUpdate}>
                  <fieldset className="admin-form-fields" disabled={busy}>
                    <div className="field-grid">
                      <label>
                        Tên khách hàng
                        <input required maxLength={150} value={editCustomerName} onChange={e=>setEditCustomerName(e.target.value)}/>
                      </label>
                      <label>
                        Số điện thoại (sửa được nếu khách gõ nhầm)
                        <input required type="tel" pattern={phonePattern} maxLength={30} value={editCustomerPhone} onChange={e=>setEditCustomerPhone(e.target.value)}/>
                      </label>
                    </div>
                    <div className="field-grid">
                      <label>
                        Đơn vị / công ty
                        <input maxLength={200} value={editCustomerOrg} onChange={e=>setEditCustomerOrg(e.target.value)}/>
                      </label>
                      <label>
                        Email
                        <input type="email" maxLength={254} value={editCustomerEmail} onChange={e=>setEditCustomerEmail(e.target.value)}/>
                      </label>
                    </div>
                    <div className="field-grid">
                      <label>
                        Tình trạng voucher
                        <select value={editIssuedStatus} onChange={e=>setEditIssuedStatus(e.target.value as VoucherRawStatus)}>
                          <option value="unused">Chưa sử dụng</option>
                          <option value="used">Đã sử dụng</option>
                          <option value="revoked">Thu hồi / hết hiệu lực</option>
                        </select>
                        {selectedIssued.status==='unused'&&selectedIssued.effectiveStatus==='expired'&&(
                          <span className="voucher-expired-hint">Mã đã quá hạn sử dụng theo ngày — đổi ngày hết hạn sang tương lai rồi bấm Lưu để gia hạn lại.</span>
                        )}
                      </label>
                      <label>
                        Mã đơn áp dụng (khi đánh dấu đã dùng)
                        <input maxLength={80} placeholder="VD: HL-20261229-ABC123" value={editIssuedOrderCode} onChange={e=>setEditIssuedOrderCode(e.target.value)}/>
                      </label>
                    </div>
                    <div className="field-grid">
                      <label>
                        Mức ưu đãi cụ thể (để trống = theo loại)
                        <input maxLength={160} value={editIssuedBenefit} onChange={e=>setEditIssuedBenefit(e.target.value)}/>
                      </label>
                      <label>
                        Hạn sử dụng (để trống = không giới hạn)
                        <input type="date" value={editIssuedExpires} onChange={e=>setEditIssuedExpires(e.target.value)}/>
                      </label>
                    </div>
                    <label>
                      Ghi chú quản trị
                      <textarea rows={2} maxLength={1000} value={editIssuedNote} onChange={e=>setEditIssuedNote(e.target.value)}/>
                    </label>
                    <button type="submit" className="button primary" disabled={busy}><Save size={15}/>{busy?'Đang lưu…':'Lưu cập nhật mã voucher'}</button>
                  </fieldset>
                </form>
              </div>
            ):(
              <div className="admin-panel">
                <h2>Chọn mã voucher để xem hoặc cập nhật tình trạng</h2>
                <p className="admin-note">Khi khách dùng mã để đặt hàng, admin bấm “Đánh dấu đã sử dụng” tại đây (hoặc sửa lại tên/SĐT nếu khách gõ nhầm). Sale trên hoalan sẽ thấy ngay tình trạng mới nhất khi tra cứu.</p>
              </div>
            )}
          </div>
        </>
      )}

      {subTab==='types'&&(
        <>
          <div className="admin-actions commerce-toolbar">
            <input aria-label="Tìm loại voucher" placeholder="Tìm theo mã hoặc tên loại voucher…" value={typeSearch} onChange={e=>setTypeSearch(e.target.value)}/>
            <button type="button" className="button secondary admin-compact" disabled={loading} onClick={()=>load()}><RefreshCw size={15}/>Tải lại</button>
            <button type="button" className="button primary admin-compact" onClick={openNewType}><Plus size={15}/>Thêm loại voucher</button>
          </div>

          <div className="admin-grid">
            <div className="admin-list-pane">
              <div className="admin-list-caption">
                <strong>{filteredTypes.length} loại voucher nội bộ</strong>
                <span>Không hiển thị bảng này cho khách</span>
              </div>
              <div className="admin-list">
                {filteredTypes.map(t=>(
                  <button type="button" key={t.id} className={editingType?.id===t.id&&!isNewType?'active':''} onClick={()=>{setIsNewType(false);setConfirmDeleteType(false);setEditingType({...t,discountKind:normalizeDiscountKind(t.discountKind),programName:t.programName||'',percentMin:t.percentMin??10,percentMax:t.percentMax??10,maxDiscountAmount:t.maxDiscountAmount??null,comboBenefit:t.comboBenefit||'',customerGroups:[...t.customerGroups]});setError('');setMessage('');}}>
                    <div className="voucher-admin-list-row">
                      <div>
                        <strong>{t.name}</strong>
                        <small>{voucherDiscountKinds[normalizeDiscountKind(t.discountKind)]}{t.programName?' · '+t.programName:''}</small>
                        <small>{formatBenefitSummary(t)} · {formatOrderRange(t.minOrderAmount,t.maxOrderAmount)}</small>
                      </div>
                      <span className={'voucher-status-pill '+(t.active?'unused':'used')}>{t.active?'Đang dùng':'Đang ẩn'}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {editingType?(
              <form className="admin-panel" onSubmit={saveType}>
                <fieldset className="admin-form-fields" disabled={busy}>
                  <h2>{isNewType?'Tạo loại voucher mới':'Biên tập loại voucher nội bộ'}</h2>

                  {!isNewType&&(
                    <div className="voucher-qr-box">
                      <h3><QrCode size={15} style={{verticalAlign:'-2px',marginRight:6}}/>Mã QR & đường dẫn in lên thiệp / đăng online</h3>
                      <p>Tải trực tiếp ảnh QR sắc nét bên dưới để ghép vào thiệp in 18×8cm hoặc đăng online. Khi khách quét sẽ vào <strong>/event/voucher</strong> và tự ghi nhận nguồn quét cho admin.</p>
                      <div className="voucher-qr-controls">
                        <select aria-label="Chọn nguồn QR" value={['thiep-in','online','facebook','zalo','cua-hang'].includes(qrSource)?qrSource:'custom'} onChange={e=>setQrSource(e.target.value==='custom'?'':e.target.value)}>
                          <option value="thiep-in">Thiệp in (thiep-in)</option>
                          <option value="online">Online chung (online)</option>
                          <option value="facebook">Facebook (facebook)</option>
                          <option value="zalo">Zalo (zalo)</option>
                          <option value="cua-hang">Tại cửa hàng (cua-hang)</option>
                          <option value="custom">Tự nhập mã nguồn khác…</option>
                        </select>
                        <input aria-label="Mã nguồn QR" placeholder="VD: su-kien-tet" value={qrSource} maxLength={60} onChange={e=>setQrSource(e.target.value)}/>
                        <button type="button" className="button primary admin-compact" onClick={()=>copyText('qr-'+editingType.id,qrUrl)}>
                          {copiedKey==='qr-'+editingType.id?<><Check size={14}/>Đã copy link</>:<><Copy size={14}/>Copy link</>}
                        </button>
                      </div>
                      <QrCardPreview url={qrUrl} filename={qrFilename}/>
                    </div>
                  )}

                  <div className="field-grid">
                    <label>
                      ID loại voucher (duy nhất)
                      <input required readOnly={!isNewType} maxLength={60} value={editingType.id} onChange={e=>setEditingType({...editingType,id:e.target.value})}/>
                    </label>
                    <label>
                      Tiền tố mã cấp cho khách
                      <input required maxLength={10} placeholder="VD: DN, VIP, KL" value={editingType.codePrefix} onChange={e=>setEditingType({...editingType,codePrefix:e.target.value.toUpperCase()})}/>
                    </label>
                  </div>

                  <div className="field-grid">
                    <label>
                      Tên loại voucher
                      <input required maxLength={150} placeholder="VD: Voucher Quà tặng doanh nghiệp" value={editingType.name} onChange={e=>setEditingType({...editingType,name:e.target.value})}/>
                    </label>
                    <label>
                      Tên chương trình (tùy chọn)
                      <input maxLength={160} placeholder="VD: Ưu đãi khai trương / Tri ân Tết" value={editingType.programName||''} onChange={e=>setEditingType({...editingType,programName:e.target.value})}/>
                    </label>
                  </div>

                  <div className="field-grid">
                    <label>
                      Hình thức giảm / ưu đãi
                      <select
                        value={normalizeDiscountKind(editingType.discountKind)}
                        onChange={e=>{
                          const nextKind=e.target.value as VoucherDiscountKind;
                          const defaultLabel=nextKind==='percent'?'Giảm':nextKind==='combo'?'Ưu đãi combo':'Giảm trực tiếp';
                          const currentLabel=(editingType.benefitLabel||'').trim();
                          const shouldSwapLabel=!currentLabel||['Giảm trực tiếp','Giảm','Ưu đãi combo'].includes(currentLabel);
                          setEditingType({
                            ...editingType,
                            discountKind:nextKind,
                            benefitLabel:shouldSwapLabel?defaultLabel:editingType.benefitLabel,
                            percentMin:editingType.percentMin||10,
                            percentMax:editingType.percentMax||10
                          });
                        }}
                      >
                        {voucherDiscountKindOrder.map(k=>(
                          <option key={k} value={k}>{voucherDiscountKinds[k]}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Nhãn ưu đãi hiển thị
                      <input required maxLength={80} placeholder="Giảm trực tiếp / Giảm / Chiết khấu mỗi đợt" value={editingType.benefitLabel} onChange={e=>setEditingType({...editingType,benefitLabel:e.target.value})}/>
                    </label>
                  </div>

                  {normalizeDiscountKind(editingType.discountKind)==='percent'?(
                    <>
                      <div className="field-grid">
                        <label>
                          Mức giảm tối thiểu (%)
                          <input type="number" min="0.5" max="100" step="0.5" required value={editingType.percentMin??10} onChange={e=>setEditingType({...editingType,percentMin:Number(e.target.value)||0})}/>
                        </label>
                        <label>
                          Mức giảm tối đa (% · nhập bằng nhau nếu cố định)
                          <input type="number" min="0.5" max="100" step="0.5" required value={editingType.percentMax??editingType.percentMin??10} onChange={e=>setEditingType({...editingType,percentMax:Number(e.target.value)||0})}/>
                        </label>
                      </div>
                      <label>
                        Giảm tối đa không quá (đ · bỏ trống nếu không giới hạn trần)
                        <input type="number" min="0" step="50000" placeholder="VD: 500000" value={editingType.maxDiscountAmount??''} onChange={e=>setEditingType({...editingType,maxDiscountAmount:e.target.value===''?null:Number(e.target.value)})}/>
                      </label>
                    </>
                  ):normalizeDiscountKind(editingType.discountKind)==='combo'?(
                    <>
                      <label>
                        Nội dung ưu đãi combo / quà tặng kèm
                        <textarea rows={2} required maxLength={300} placeholder="VD: Miễn phí giao nội thành & tặng combo lá phụ trang trí, hoặc Đặt từ 2 chậu giảm 10% chậu thứ 2" value={editingType.comboBenefit||''} onChange={e=>setEditingType({...editingType,comboBenefit:e.target.value})}/>
                      </label>
                      <div className="field-grid">
                        <label>
                          Giảm thêm tiền mặt tối thiểu (đ · để 0 nếu chỉ tặng quà/dịch vụ)
                          <input type="number" min="0" step="10000" value={editingType.discountMin} onChange={e=>setEditingType({...editingType,discountMin:Number(e.target.value)||0})}/>
                        </label>
                        <label>
                          Giảm thêm tiền mặt tối đa (đ)
                          <input type="number" min="0" step="10000" value={editingType.discountMax} onChange={e=>setEditingType({...editingType,discountMax:Number(e.target.value)||0})}/>
                        </label>
                      </div>
                    </>
                  ):(
                    <div className="field-grid">
                      <label>
                        Mức giảm tối thiểu (đ)
                        <input type="number" min="0" step="10000" required value={editingType.discountMin} onChange={e=>setEditingType({...editingType,discountMin:Number(e.target.value)||0})}/>
                      </label>
                      <label>
                        Mức giảm tối đa (đ · nhập bằng nhau nếu giảm cố định)
                        <input type="number" min="0" step="10000" required value={editingType.discountMax} onChange={e=>setEditingType({...editingType,discountMax:Number(e.target.value)||0})}/>
                      </label>
                    </div>
                  )}

                  <label>
                    Ghi chú ưu đãi phụ / thay thế (tùy chọn)
                    <input maxLength={200} placeholder="VD: Hoặc hỗ trợ phí giao tối đa 50.000 đ" value={editingType.extraNote} onChange={e=>setEditingType({...editingType,extraNote:e.target.value})}/>
                  </label>

                  <p className="admin-note" style={{margin:'-4px 0 4px'}}>
                    Hiển thị tóm tắt ưu đãi: <strong>{formatBenefitSummary(editingType)}</strong>
                  </p>

                  <div className="field-grid">
                    <label>
                      Đơn hàng tối thiểu (đ · dùng để tự đề xuất theo ngân sách khách)
                      <input type="number" min="0" step="100000" required value={editingType.minOrderAmount} onChange={e=>setEditingType({...editingType,minOrderAmount:Number(e.target.value)||0})}/>
                    </label>
                    <label>
                      Đơn hàng tối đa (đ · bỏ trống nếu không giới hạn)
                      <input type="number" min="0" step="100000" value={editingType.maxOrderAmount??''} onChange={e=>setEditingType({...editingType,maxOrderAmount:e.target.value===''?null:Number(e.target.value)})}/>
                    </label>
                  </div>

                  <div className="field-grid">
                    <label>
                      Hiệu lực mặc định sau khi cấp (ngày)
                      <input type="number" min="1" max="3650" value={editingType.validDays??''} onChange={e=>setEditingType({...editingType,validDays:e.target.value===''?null:Number(e.target.value)})}/>
                    </label>
                    <label>
                      Thứ tự sắp xếp
                      <input type="number" min="0" max="9999" value={editingType.sortOrder} onChange={e=>setEditingType({...editingType,sortOrder:Number(e.target.value)||0})}/>
                    </label>
                  </div>

                  <label>
                    Điều kiện áp dụng (dùng cho nội bộ & tin nhắn gửi khách)
                    <textarea rows={3} maxLength={1000} value={editingType.description} onChange={e=>setEditingType({...editingType,description:e.target.value})}/>
                  </label>

                  <label className="check-label">
                    <input type="checkbox" checked={editingType.active} onChange={e=>setEditingType({...editingType,active:e.target.checked})}/>
                    <span>Đang áp dụng để gợi ý và duyệt cấp voucher</span>
                  </label>

                  <div className="voucher-inline-actions">
                    <button type="submit" className="button primary" disabled={busy}><Save size={15}/>{busy?'Đang lưu…':'Lưu loại voucher'}</button>
                    {!isNewType&&(confirmDeleteType?(
                      <>
                        <button type="button" className="voucher-danger-btn" disabled={busy} onClick={removeType}><Trash2 size={14}/> Xác nhận xóa</button>
                        <button type="button" className="button secondary" disabled={busy} onClick={()=>setConfirmDeleteType(false)}>Hủy</button>
                      </>
                    ):(
                      <button type="button" className="voucher-danger-btn" disabled={busy} onClick={()=>setConfirmDeleteType(true)}><Trash2 size={14}/> Xóa loại voucher</button>
                    ))}
                  </div>
                </fieldset>
              </form>
            ):(
              <div className="admin-panel">
                <h2>Chọn loại voucher để biên tập hoặc tải mã QR</h2>
                <p className="admin-note">Bảng hạng voucher chỉ dùng nội bộ để admin duyệt cấp theo mức tiền khách đăng ký — không hiện công khai cho khách.</p>
                <div className="voucher-qr-box" style={{marginTop:14}}>
                  <h3><QrCode size={15} style={{verticalAlign:'-2px',marginRight:6}}/>Mã QR chung của trang sự kiện</h3>
                  <QrCardPreview url={origin+'/event/voucher'} filename="qr-event-voucher-chung"/>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {subTab==='eventPage'&&eventDraft&&(
        <form className="admin-panel voucher-event-editor" onSubmit={saveEventConfig}>
          <fieldset className="admin-form-fields" disabled={busy}>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
              <div>
                <h2 style={{margin:0}}>Nội dung & cấp độ chậu lan trên /event/voucher</h2>
                <p className="admin-note" style={{marginTop:4}}>Tự soạn tiêu đề, logo, ảnh nền mờ và các thẻ mốc ngân sách có ảnh hoa lan mà khách thấy khi quét mã QR.</p>
              </div>
              <a className="button secondary admin-compact" href="/event/voucher" target="_blank" rel="noreferrer">
                <ExternalLink size={14}/>Xem trang khách
              </a>
            </div>

            <div className="field-grid">
              <label>
                Tên thương hiệu hiển thị đầu trang
                <input required maxLength={80} value={eventDraft.brandName} onChange={e=>setEventDraft({...eventDraft,brandName:e.target.value})}/>
              </label>
              <label>
                Dòng tiêu đề chính đầu trang
                <input required maxLength={160} placeholder="Voucher dành cho bạn" value={eventDraft.headline} onChange={e=>setEventDraft({...eventDraft,headline:e.target.value})}/>
              </label>
            </div>

            <VoucherImagePicker
              label="Logo thương hiệu dùng chung (đồng bộ cả trang đặt hoa, /event/voucher & trang sale — nên dùng PNG nền trong suốt)"
              value={logoDraft}
              disabled={busy}
              isLogo
              onChange={url=>setLogoDraft(url)}
            />

            <VoucherImagePicker
              label="Ảnh nền mờ phía sau toàn trang"
              value={eventDraft.heroImage}
              disabled={busy}
              onChange={url=>setEventDraft({...eventDraft,heroImage:url})}
            />

            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap',marginTop:8}}>
              <h3 style={{margin:0,fontSize:16,color:'#234432'}}>Các cấp độ chậu lan theo ngân sách ({eventDraft.tiers.length})</h3>
              <button type="button" className="button secondary admin-compact" disabled={busy||eventDraft.tiers.length>=12} onClick={addTier}>
                <Plus size={14}/>Thêm cấp độ lan
              </button>
            </div>

            <div className="voucher-tier-editor-list">
              {eventDraft.tiers.map((tier,idx)=>(
                <div className="voucher-tier-editor-item" key={tier.id}>
                  <div className="voucher-tier-editor-head">
                    <strong>{tier.title||'Cấp độ chậu lan mới'}{tier.priceLabel?' · '+tier.priceLabel:''}</strong>
                    <div className="voucher-tier-editor-controls">
                      <button type="button" className="button secondary admin-compact" disabled={idx===0} onClick={()=>moveTier(idx,-1)} aria-label="Đưa lên"><ArrowUp size={14}/></button>
                      <button type="button" className="button secondary admin-compact" disabled={idx===eventDraft.tiers.length-1} onClick={()=>moveTier(idx,1)} aria-label="Đưa xuống"><ArrowDown size={14}/></button>
                      {eventDraft.tiers.length>1&&(
                        <button type="button" className="voucher-danger-btn" style={{minHeight:34,padding:'4px 10px'}} onClick={()=>removeTier(idx)}><Trash2 size={14}/></button>
                      )}
                    </div>
                  </div>

                  <div className="field-grid">
                    <label>
                      Tên dáng / cấp độ chậu lan
                      <input required maxLength={120} placeholder="VD: Chậu tặng & khai trương" value={tier.title} onChange={e=>updateTier(idx,{title:e.target.value})}/>
                    </label>
                    <label>
                      Khoảng ngân sách hiển thị trên thẻ
                      <input required maxLength={80} placeholder="VD: 1,8 – 5 triệu" value={tier.priceLabel} onChange={e=>updateTier(idx,{priceLabel:e.target.value})}/>
                    </label>
                  </div>

                  <div className="field-grid">
                    <label>
                      Khoảng tiền gợi ý duyệt voucher — Từ (đ)
                      <input
                        type="number"
                        min="0"
                        step="100000"
                        required
                        value={tier.minAmount}
                        onChange={e=>{
                          const minAmount=Number(e.target.value)||0;
                          const maxAmount=tier.maxAmount;
                          const amount=maxAmount!=null?Math.round((minAmount+maxAmount)/2):minAmount;
                          updateTier(idx,{minAmount,amount});
                        }}
                      />
                    </label>
                    <label>
                      Đến (đ · bỏ trống nếu không giới hạn trên)
                      <input
                        type="number"
                        min="0"
                        step="100000"
                        placeholder="Không giới hạn"
                        value={tier.maxAmount??''}
                        onChange={e=>{
                          const maxAmount=e.target.value===''?null:Number(e.target.value)||0;
                          const amount=maxAmount!=null?Math.round((tier.minAmount+maxAmount)/2):tier.minAmount;
                          updateTier(idx,{maxAmount,amount});
                        }}
                      />
                    </label>
                  </div>

                  <label className="check-label">
                    <input type="checkbox" checked={tier.active} onChange={e=>updateTier(idx,{active:e.target.checked})}/>
                    <span>Hiển thị cấp độ này cho khách</span>
                  </label>

                  <label>
                    Mô tả ngắn loại lan khách nhận được ở tầm giá này
                    <textarea rows={2} maxLength={400} placeholder="VD: Hồ điệp 7–12 cành phối lá phụ" value={tier.orchidSummary} onChange={e=>updateTier(idx,{orchidSummary:e.target.value})}/>
                  </label>

                  <VoucherImagePicker
                    label="Ảnh nền hoa lan minh họa"
                    value={tier.img}
                    disabled={busy}
                    onChange={url=>updateTier(idx,{img:url})}
                  />
                </div>
              ))}
            </div>

            <div className="voucher-inline-actions">
              <button type="submit" className="button primary" disabled={busy}><Save size={15}/>{busy?'Đang lưu…':'Lưu giao diện /event/voucher'}</button>
            </div>
          </fieldset>
        </form>
      )}
    </div>
  );
}
