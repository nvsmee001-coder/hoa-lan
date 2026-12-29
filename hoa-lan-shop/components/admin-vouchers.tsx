'use client';

import {useEffect,useMemo,useState} from 'react';
import {Check,CheckCircle2,Copy,Gift,Plus,QrCode,RefreshCw,Save,Sparkles,Trash2} from 'lucide-react';
import {api,money} from '@/lib/client';
import {phonePattern} from '@/lib/contact-validation';
import {
  voucherCustomerGroups,
  voucherCustomerGroupOrder,
  voucherRegistrationStatuses,
  voucherIssuedStatuses,
  formatBenefitSummary,
  formatOrderRange,
  type VoucherCustomerGroup,
  type VoucherEffectiveStatus,
  type VoucherRawStatus,
  type VoucherType
} from '@/lib/shared/vouchers.cjs';
import './admin-vouchers.css';

type SubTab='registrations'|'issued'|'types';
type Registration={
  id:string;code:string;status:'pending'|'approved'|'rejected';customerGroup:VoucherCustomerGroup;
  name:string;phone:string;organization:string;email:string;desiredAmount:number|null;budgetLabel:string;
  note:string;sourceChannel:string;sourceVoucherTypeId:string;issuedVoucherId:string|null;
  issuedVoucher:{id:string;code:string;voucherTypeName:string;benefitSummary:string;effectiveStatus:VoucherEffectiveStatus;expiresAt:string|null}|null;
  adminNote:string;createdAt:string;updatedAt:string;suggestedTypeId:string;suggestedTypeName:string;suggestedReason:string;
};
type IssuedVoucher={
  id:string;code:string;voucherTypeId:string;voucherTypeName:string;registrationId:string|null;
  status:VoucherRawStatus;effectiveStatus:VoucherEffectiveStatus;customerGroup:VoucherCustomerGroup;
  customerName:string;customerPhone:string;customerOrg:string;customerEmail:string;
  desiredAmount:number|null;benefitOverride:string;benefitSummary:string;orderRangeText:string;
  adminNote:string;usedOrderCode:string;issuedAt:string;expiresAt:string|null;usedAt:string|null;
};
type VoucherOverview={
  types:VoucherType[];registrations:Registration[];issued:IssuedVoucher[];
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
function buildCustomerMessage(v:{code:string;customerName:string;voucherTypeName:string;benefitSummary:string;orderRangeText?:string;expiresAt:string|null}){
  const exp=v.expiresAt?'Hạn sử dụng đến hết ngày '+new Date(v.expiresAt).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})+'.':'';
  return [
    `Chào ${v.customerName}, cửa hàng gửi bạn mã ưu đãi ${v.voucherTypeName}:`,
    `- Mã voucher riêng của bạn: ${v.code}`,
    `- Ưu đãi: ${v.benefitSummary}`,
    v.orderRangeText?`- Điều kiện: ${v.orderRangeText}`:'',
    exp?`- ${exp}`:'',
    'Bạn gửi mã này cho nhân viên tư vấn khi đặt chậu hoa lan để được áp dụng ưu đãi nhé.'
  ].filter(Boolean).join('\n');
}

export function AdminVouchers({onChangeCount}:{onChangeCount?:(pending:number)=>void}){
  const [subTab,setSubTab]=useState<SubTab>('registrations');
  const [data,setData]=useState<VoucherOverview|null>(null);
  const [loading,setLoading]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [copiedKey,setCopiedKey]=useState('');

  // Filters
  const [regSearch,setRegSearch]=useState('');
  const [regStatus,setRegStatus]=useState('pending');
  const [regGroup,setRegGroup]=useState('');
  const [issuedSearch,setIssuedSearch]=useState('');
  const [issuedStatus,setIssuedStatus]=useState('all');
  const [typeSearch,setTypeSearch]=useState('');

  // Selected records
  const [selectedRegId,setSelectedRegId]=useState<string|null>(null);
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
  const [directGroup,setDirectGroup]=useState<VoucherCustomerGroup>('individual');

  // Edit issued voucher state
  const [editIssuedStatus,setEditIssuedStatus]=useState<VoucherRawStatus>('unused');
  const [editIssuedOrderCode,setEditIssuedOrderCode]=useState('');
  const [editIssuedBenefit,setEditIssuedBenefit]=useState('');
  const [editIssuedExpires,setEditIssuedExpires]=useState('');
  const [editIssuedNote,setEditIssuedNote]=useState('');

  async function load(params?:{rs?:string;rq?:string;rg?:string;is?:string;iq?:string}){
    setLoading(true);
    setError('');
    try{
      const sp=new URLSearchParams();
      sp.set('regStatus',params?.rs??regStatus);
      if((params?.rq??regSearch).trim())sp.set('regSearch',(params?.rq??regSearch).trim());
      if(params?.rg??regGroup)sp.set('regGroup',params?.rg??regGroup);
      sp.set('issuedStatus',params?.is??issuedStatus);
      if((params?.iq??issuedSearch).trim())sp.set('issuedSearch',(params?.iq??issuedSearch).trim());
      const next=await api<VoucherOverview>('admin/vouchers?'+sp.toString());
      setData(next);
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
  },[regStatus,regSearch,regGroup,issuedStatus,issuedSearch]);

  const activeTypes=useMemo(()=>(data?.types||[]).filter(t=>t.active),[data]);
  const selectedReg=useMemo(()=>data?.registrations.find(r=>r.id===selectedRegId)||null,[data,selectedRegId]);
  const selectedIssued=useMemo(()=>data?.issued.find(v=>v.id===selectedIssuedId)||null,[data,selectedIssuedId]);
  const filteredTypes=useMemo(()=>{
    const q=typeSearch.trim().toLowerCase();
    return (data?.types||[]).filter(t=>!q||t.name.toLowerCase().includes(q)||t.id.toLowerCase().includes(q));
  },[data,typeSearch]);

  function selectRegistration(reg:Registration){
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
    setDirectGroup('individual');
    setError('');
    setMessage('');
  }

  function openNewType(){
    setIsNewType(true);
    setConfirmDeleteType(false);
    setEditingType({
      id:'vc_'+Date.now().toString(36),
      name:'',
      codePrefix:'VO',
      customerGroups:['individual'],
      benefitLabel:'Giảm trực tiếp',
      discountMin:100000,
      discountMax:300000,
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
      setRegStatus('all');
      await load({rs:'all'});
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
        customerGroup:directGroup,
        customerName:directName.trim(),
        customerPhone:directPhone.trim(),
        customerOrg:directOrg.trim(),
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

  async function saveIssuedUpdate(e:React.FormEvent){
    e.preventDefault();
    if(!selectedIssued||busy)return;
    setBusy(true);setError('');setMessage('');
    try{
      const updated=await api<IssuedVoucher>('admin/vouchers/issued/'+selectedIssued.id,'PUT',{
        status:editIssuedStatus,
        usedOrderCode:editIssuedOrderCode.trim(),
        benefitOverride:editIssuedBenefit.trim(),
        expiresAt:editIssuedExpires||null,
        adminNote:editIssuedNote.trim()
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

  async function saveType(e:React.FormEvent){
    e.preventDefault();
    if(!editingType||busy)return;
    setBusy(true);setError('');setMessage('');
    try{
      const saved=await api<VoucherType>('admin/vouchers/types','PUT',editingType);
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

  const origin=typeof window!=='undefined'?window.location.origin:'https://dathoa.smee.vn';
  const qrUrl=editingType&&!isNewType
    ? `${origin}/event/voucher?type=${encodeURIComponent(editingType.id)}${qrSource.trim()?'&src='+encodeURIComponent(qrSource.trim()):''}`
    : `${origin}/event/voucher`;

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
      </nav>

      {error&&<p className="error-message" role="alert">{error}</p>}
      {message&&<p className="admin-message" role="status"><CheckCircle2 size={15}/>{message}</p>}

      {subTab==='registrations'&&(
        <>
          <div className="admin-actions commerce-toolbar">
            <input aria-label="Tìm đăng ký voucher" placeholder="Tìm tên, SĐT, công ty, mã đăng ký, nguồn QR…" value={regSearch} onChange={e=>setRegSearch(e.target.value)}/>
            <select aria-label="Lọc trạng thái đăng ký" value={regStatus} onChange={e=>setRegStatus(e.target.value)}>
              <option value="pending">Chờ duyệt cấp mã</option>
              <option value="approved">Đã cấp mã</option>
              <option value="rejected">Không duyệt</option>
              <option value="all">Tất cả đăng ký</option>
            </select>
            <select aria-label="Lọc nhóm khách" value={regGroup} onChange={e=>setRegGroup(e.target.value)}>
              <option value="">Mọi nhóm khách</option>
              {voucherCustomerGroupOrder.map(g=><option key={g} value={g}>{voucherCustomerGroups[g]}</option>)}
            </select>
            <button type="button" className="button secondary admin-compact" disabled={loading} onClick={()=>load()}><RefreshCw size={15}/>Tải lại</button>
          </div>

          <div className="admin-grid">
            <div className="admin-list-pane">
              <div className="admin-list-caption">
                <strong>{data?.registrations.length||0} đăng ký</strong>
                <span>{loading?'Đang tải…':'Quét QR /event/voucher'}</span>
              </div>
              <div className="admin-list">
                {(data?.registrations||[]).map(r=>(
                  <button type="button" key={r.id} className={selectedRegId===r.id?'active':''} onClick={()=>selectRegistration(r)}>
                    <div className="voucher-admin-list-row">
                      <div>
                        <strong>{r.name} · {r.phone}</strong>
                        <small>{voucherCustomerGroups[r.customerGroup]}{r.organization?' · '+r.organization:''}</small>
                        <small>Nhu cầu: {r.desiredAmount!=null?money(r.desiredAmount):r.budgetLabel} · Nguồn: {r.sourceChannel}</small>
                        {r.issuedVoucher&&<small className="voucher-code-mono">{r.issuedVoucher.code}</small>}
                      </div>
                      <span className={'voucher-status-pill '+r.status}>{voucherRegistrationStatuses[r.status]}</span>
                    </div>
                  </button>
                ))}
                {!loading&&!data?.registrations.length&&<div className="admin-empty">Chưa có đăng ký nhận voucher phù hợp.</div>}
              </div>
            </div>

            {selectedReg?(
              <div className="admin-panel">
                <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap',marginBottom:12}}>
                  <h2 style={{margin:0}}>Hồ sơ {selectedReg.code}</h2>
                  <span className={'voucher-status-pill '+selectedReg.status}>{voucherRegistrationStatuses[selectedReg.status]}</span>
                </div>

                <dl className="voucher-detail-dl">
                  <div><dt>Nhóm khách hàng</dt><dd>{voucherCustomerGroups[selectedReg.customerGroup]}</dd></div>
                  <div><dt>Người liên hệ</dt><dd>{selectedReg.name}</dd></div>
                  <div><dt>Số điện thoại / Zalo</dt><dd>{selectedReg.phone}</dd></div>
                  {selectedReg.organization&&<div><dt>Đơn vị / công ty</dt><dd>{selectedReg.organization}</dd></div>}
                  {selectedReg.email&&<div><dt>Email</dt><dd>{selectedReg.email}</dd></div>}
                  <div><dt>Nhu cầu dự kiến</dt><dd>{selectedReg.desiredAmount!=null?money(selectedReg.desiredAmount):'—'}{selectedReg.budgetLabel?' ('+selectedReg.budgetLabel+')':''}</dd></div>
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
                        <button type="button" className="button primary admin-compact" onClick={()=>copyText('reg-msg',buildCustomerMessage({code:selectedReg.issuedVoucher!.code,customerName:selectedReg.name,voucherTypeName:selectedReg.issuedVoucher!.voucherTypeName,benefitSummary:selectedReg.issuedVoucher!.benefitSummary,expiresAt:selectedReg.issuedVoucher!.expiresAt}))}>
                          {copiedKey==='reg-msg'?<><Check size={14}/>Đã copy tin nhắn</>:<><Copy size={14}/>Copy tin nhắn gửi khách</>}
                        </button>
                      </div>
                    </div>
                    <button type="button" className="button secondary" onClick={()=>{const found=data?.issued.find(v=>v.id===selectedReg.issuedVoucher?.id);setSubTab('issued');if(found)selectIssued(found);}}>Xem chi tiết mã trong tab Mã đã cấp</button>
                  </div>
                ):(
                  <form onSubmit={approveRegistration}>
                    <fieldset className="admin-form-fields" disabled={busy}>
                      {selectedReg.suggestedTypeId&&(
                        <div className="voucher-suggest-box">
                          <div>
                            <small><Sparkles size={12} style={{verticalAlign:'-2px',marginRight:4}}/>Đề xuất tự động theo mức tiền đăng ký</small>
                            <strong>{selectedReg.suggestedTypeName}</strong>
                            <span>{selectedReg.suggestedReason}</span>
                          </div>
                          <button type="button" className="button secondary admin-compact" onClick={()=>{
                            setIssueTypeId(selectedReg.suggestedTypeId);
                            const vt=data?.types.find(t=>t.id===selectedReg.suggestedTypeId);
                            setIssueExpiresAt(addDaysInput(vt?.validDays));
                          }}>Chọn loại đề xuất</button>
                        </div>
                      )}

                      <label>
                        Loại voucher duyệt cấp (admin có quyền chọn bất kỳ loại nào)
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
                <p className="admin-note">Hệ thống tự đề xuất loại voucher phù hợp theo số tiền khách đăng ký, nhưng bạn luôn có toàn quyền chọn hạng voucher và hạn dùng trước khi cấp mã riêng.</p>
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
                  <p className="admin-note">Dùng khi cần tạo ngay mã voucher riêng cho khách liên hệ qua Zalo / cửa hàng mà không qua form quét QR.</p>
                  <div className="field-grid">
                    <label>Tên khách hàng<input required maxLength={150} value={directName} onChange={e=>setDirectName(e.target.value)}/></label>
                    <label>Số điện thoại<input required type="tel" pattern={phonePattern} maxLength={30} value={directPhone} onChange={e=>setDirectPhone(e.target.value)}/></label>
                  </div>
                  <div className="field-grid">
                    <label>Nhóm khách<select value={directGroup} onChange={e=>setDirectGroup(e.target.value as VoucherCustomerGroup)}>{voucherCustomerGroupOrder.map(g=><option key={g} value={g}>{voucherCustomerGroups[g]}</option>)}</select></label>
                    <label>Đơn vị / công ty (tùy chọn)<input maxLength={200} value={directOrg} onChange={e=>setDirectOrg(e.target.value)}/></label>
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
                    <small>{selectedIssued.voucherTypeName}</small>
                    <strong>{selectedIssued.code}</strong>
                    <small>{selectedIssued.benefitSummary} · {selectedIssued.orderRangeText}</small>
                  </div>
                  <div className="voucher-code-actions">
                    <span className={'voucher-status-pill '+selectedIssued.effectiveStatus}>{voucherIssuedStatuses[selectedIssued.effectiveStatus]}</span>
                    <button type="button" className="button secondary admin-compact" onClick={()=>copyText('code-'+selectedIssued.id,selectedIssued.code)}>
                      {copiedKey==='code-'+selectedIssued.id?<><Check size={14}/>Đã copy mã</>:<><Copy size={14}/>Copy mã</>}
                    </button>
                    <button type="button" className="button primary admin-compact" onClick={()=>copyText('msg-'+selectedIssued.id,buildCustomerMessage(selectedIssued))}>
                      {copiedKey==='msg-'+selectedIssued.id?<><Check size={14}/>Đã copy tin nhắn</>:<><Copy size={14}/>Copy tin nhắn gửi khách</>}
                    </button>
                  </div>
                </div>

                <dl className="voucher-detail-dl">
                  <div><dt>Khách hàng</dt><dd>{selectedIssued.customerName} · {selectedIssued.customerPhone}</dd></div>
                  <div><dt>Nhóm</dt><dd>{voucherCustomerGroups[selectedIssued.customerGroup]}{selectedIssued.customerOrg?' · '+selectedIssued.customerOrg:''}</dd></div>
                  <div><dt>Ngày cấp</dt><dd>{fmtDateTime(selectedIssued.issuedAt)}</dd></div>
                  <div><dt>Hạn sử dụng</dt><dd>{selectedIssued.expiresAt?fmtDateTime(selectedIssued.expiresAt):'Không giới hạn'}</dd></div>
                  {selectedIssued.usedAt&&<div><dt>Thời điểm sử dụng</dt><dd>{fmtDateTime(selectedIssued.usedAt)}</dd></div>}
                </dl>

                <form onSubmit={saveIssuedUpdate}>
                  <fieldset className="admin-form-fields" disabled={busy}>
                    <div className="field-grid">
                      <label>
                        Tình trạng voucher
                        <select value={editIssuedStatus} onChange={e=>setEditIssuedStatus(e.target.value as VoucherRawStatus)}>
                          <option value="unused">Chưa sử dụng</option>
                          <option value="used">Đã sử dụng</option>
                          <option value="revoked">Thu hồi / hết hiệu lực</option>
                        </select>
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
                    <button type="submit" className="button primary" disabled={busy}><Save size={15}/>{busy?'Đang lưu…':'Cập nhật trạng thái mã'}</button>
                  </fieldset>
                </form>
              </div>
            ):(
              <div className="admin-panel">
                <h2>Chọn mã voucher để xem hoặc cập nhật tình trạng</h2>
                <p className="admin-note">Khi khách dùng mã để đặt hàng, admin đánh dấu “Đã sử dụng” tại đây. Sale trên hoalan sẽ thấy ngay tình trạng mới nhất khi tra cứu.</p>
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
                <strong>{filteredTypes.length} loại voucher</strong>
                <span>Mỗi loại có ID và link QR riêng</span>
              </div>
              <div className="admin-list">
                {filteredTypes.map(t=>(
                  <button type="button" key={t.id} className={editingType?.id===t.id&&!isNewType?'active':''} onClick={()=>{setIsNewType(false);setConfirmDeleteType(false);setEditingType({...t,customerGroups:[...t.customerGroups]});setError('');setMessage('');}}>
                    <div className="voucher-admin-list-row">
                      <div>
                        <strong>{t.name}</strong>
                        <small>ID: {t.id} · Tiền tố mã: {t.codePrefix}</small>
                        <small>{formatBenefitSummary(t)} · {formatOrderRange(t.minOrderAmount,t.maxOrderAmount)}</small>
                      </div>
                      <span className={'voucher-status-pill '+(t.active?'unused':'used')}>{t.active?'Đang bật':'Đang ẩn'}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {editingType?(
              <form className="admin-panel" onSubmit={saveType}>
                <fieldset className="admin-form-fields" disabled={busy}>
                  <h2>{isNewType?'Tạo loại voucher mới':'Biên tập loại voucher'}</h2>

                  {!isNewType&&(
                    <div className="voucher-qr-box">
                      <h3><QrCode size={15} style={{verticalAlign:'-2px',marginRight:6}}/>Đường dẫn gắn mã QR cho loại voucher này</h3>
                      <p>Dùng link bên dưới để tạo mã QR in lên thiệp hoặc đăng online. Khi khách quét sẽ vào thẳng trang <strong>/event/voucher</strong> và tự ghi nhận nguồn quét.</p>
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
                          {copiedKey==='qr-'+editingType.id?<><Check size={14}/>Đã copy link</>:<><Copy size={14}/>Copy link tạo QR</>}
                        </button>
                      </div>
                      <div className="voucher-qr-url">{qrUrl}</div>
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

                  <label>
                    Tên loại voucher
                    <input required maxLength={150} placeholder="VD: Voucher Quà tặng doanh nghiệp" value={editingType.name} onChange={e=>setEditingType({...editingType,name:e.target.value})}/>
                  </label>

                  <div>
                    <span style={{fontSize:13,fontWeight:500,color:'#3a523c'}}>Nhóm khách hàng phù hợp (dùng để gợi ý duyệt)</span>
                    <div className="voucher-group-checks">
                      {voucherCustomerGroupOrder.map(g=>(
                        <label key={g}>
                          <input
                            type="checkbox"
                            checked={editingType.customerGroups.includes(g)}
                            onChange={e=>{
                              const next=e.target.checked
                                ? [...editingType.customerGroups,g]
                                : editingType.customerGroups.filter(x=>x!==g);
                              setEditingType({...editingType,customerGroups:next});
                            }}
                          />
                          <span>{voucherCustomerGroups[g]}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="field-grid">
                    <label>
                      Nhãn ưu đãi
                      <input required maxLength={80} placeholder="Giảm trực tiếp / Chiết khấu mỗi đợt" value={editingType.benefitLabel} onChange={e=>setEditingType({...editingType,benefitLabel:e.target.value})}/>
                    </label>
                    <label>
                      Ghi chú ưu đãi phụ (tùy chọn)
                      <input maxLength={200} placeholder="VD: Hoặc hỗ trợ phí giao tối đa 50.000 đ" value={editingType.extraNote} onChange={e=>setEditingType({...editingType,extraNote:e.target.value})}/>
                    </label>
                  </div>

                  <div className="field-grid">
                    <label>
                      Mức giảm tối thiểu (đ)
                      <input type="number" min="0" step="10000" required value={editingType.discountMin} onChange={e=>setEditingType({...editingType,discountMin:Number(e.target.value)||0})}/>
                    </label>
                    <label>
                      Mức giảm tối đa (đ)
                      <input type="number" min="0" step="10000" required value={editingType.discountMax} onChange={e=>setEditingType({...editingType,discountMax:Number(e.target.value)||0})}/>
                    </label>
                  </div>

                  <div className="field-grid">
                    <label>
                      Đơn hàng tối thiểu (đ)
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
                      Thứ tự hiển thị
                      <input type="number" min="0" max="9999" value={editingType.sortOrder} onChange={e=>setEditingType({...editingType,sortOrder:Number(e.target.value)||0})}/>
                    </label>
                  </div>

                  <label>
                    Mô tả điều kiện hiển thị cho khách
                    <textarea rows={3} maxLength={1000} value={editingType.description} onChange={e=>setEditingType({...editingType,description:e.target.value})}/>
                  </label>

                  <label className="check-label">
                    <input type="checkbox" checked={editingType.active} onChange={e=>setEditingType({...editingType,active:e.target.checked})}/>
                    <span>Hiển thị loại voucher này trên trang /event/voucher và dùng để đề xuất duyệt</span>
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
                <h2>Chọn loại voucher để biên tập hoặc lấy link QR</h2>
                <p className="admin-note">Đường dẫn chung của sự kiện voucher: <strong>{origin}/event/voucher</strong>. Chọn từng loại bên trái để lấy link QR riêng theo từng mẫu thiệp và kênh quảng bá.</p>
                <button type="button" className="button secondary" style={{marginTop:10}} onClick={()=>copyText('base-qr',origin+'/event/voucher')}>
                  {copiedKey==='base-qr'?<><Check size={14}/>Đã copy link chung</>:<><Copy size={14}/>Copy link /event/voucher</>}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
