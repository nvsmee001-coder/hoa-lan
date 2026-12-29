'use client';

import {useMemo,useRef,useState} from 'react';
import {CheckCircle2,Flower2,Gift,LoaderCircle,Store} from 'lucide-react';
import {api,money,requestId} from '@/lib/client';
import {phonePattern} from '@/lib/contact-validation';
import {ContactActions} from './contact-actions';
import {
  voucherCustomerGroups,
  voucherCustomerGroupOrder,
  voucherBudgetPresets,
  formatBenefitSummary,
  formatOrderRange,
  type VoucherCustomerGroup,
  type VoucherType
} from '@/lib/shared/vouchers.cjs';
import './customer-journey.css';
import './voucher-event.css';

type EventShop={shopName:string;tagline:string;phone:string;zaloPhone?:string;contactHours?:string};

const groupHints:Record<VoucherCustomerGroup,string>={
  individual:'Mua tặng gia đình, bạn bè',
  organization:'Quà tặng đối tác, khai trương, sự kiện',
  partner:'Cộng tác viên, đại lý đặt hàng theo đợt'
};

function parseAmountInput(raw:string):number|null{
  const digits=raw.replace(/[^\d]/g,'');
  if(!digits)return null;
  const n=Number(digits);
  return Number.isSafeInteger(n)&&n>=0?n:null;
}

function formatDigitsInput(raw:string):string{
  const n=parseAmountInput(raw);
  return n==null?'':n.toLocaleString('vi-VN');
}

export function VoucherEventClient({
  shop,
  voucherTypes,
  initialTypeId,
  sourceChannel
}:{
  shop:EventShop;
  voucherTypes:VoucherType[];
  initialTypeId:string;
  sourceChannel:string;
}){
  const highlighted=useMemo(()=>voucherTypes.find(t=>t.id===initialTypeId)||null,[voucherTypes,initialTypeId]);
  const defaultGroup:VoucherCustomerGroup=highlighted?.customerGroups?.[0]||'individual';
  const defaultPreset=useMemo(()=>{
    if(!highlighted)return null;
    const min=highlighted.minOrderAmount||0;
    const max=highlighted.maxOrderAmount??Infinity;
    return voucherBudgetPresets.find(p=>p.amount>=min&&p.amount<=max)||null;
  },[highlighted]);

  const [customerGroup,setCustomerGroup]=useState<VoucherCustomerGroup>(defaultGroup);
  const [name,setName]=useState('');
  const [phone,setPhone]=useState('');
  const [organization,setOrganization]=useState('');
  const [email,setEmail]=useState('');
  const [selectedPreset,setSelectedPreset]=useState<string>(defaultPreset?.id||'');
  const [amountInput,setAmountInput]=useState<string>(defaultPreset?defaultPreset.amount.toLocaleString('vi-VN'):'');
  const [note,setNote]=useState('');
  const [sending,setSending]=useState(false);
  const [error,setError]=useState('');
  const [submitted,setSubmitted]=useState<{code:string;name:string;phone:string;customerGroup:VoucherCustomerGroup;organization:string;desiredAmount:number|null;budgetLabel:string}|null>(null);
  const idemKey=useRef(requestId());

  const parsedAmount=parseAmountInput(amountInput);

  function pickPreset(preset:{id:string;label:string;amount:number}){
    setSelectedPreset(preset.id);
    setAmountInput(preset.amount.toLocaleString('vi-VN'));
    setError('');
  }

  async function onSubmit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(sending)return;
    const presetObj=voucherBudgetPresets.find(p=>p.id===selectedPreset);
    const budgetLabel=presetObj?presetObj.label:(parsedAmount!=null?'Khoảng '+money(parsedAmount):'');
    if(parsedAmount==null&&!budgetLabel){
      setError('Vui lòng chọn một mức nhu cầu dự kiến hoặc nhập số tiền mong muốn.');
      return;
    }
    setSending(true);
    setError('');
    try{
      const result=await api<{id:string;code:string}>('event/voucher/register','POST',{
        idempotencyKey:idemKey.current,
        customerGroup,
        name:name.trim(),
        phone:phone.trim(),
        organization:organization.trim(),
        email:email.trim(),
        desiredAmount:parsedAmount,
        budgetLabel,
        note:note.trim(),
        sourceChannel:sourceChannel||'direct',
        sourceVoucherTypeId:highlighted?.id||initialTypeId||''
      });
      setSubmitted({
        code:result.code,
        name:name.trim(),
        phone:phone.trim(),
        customerGroup,
        organization:organization.trim(),
        desiredAmount:parsedAmount,
        budgetLabel
      });
      window.scrollTo({top:0,behavior:'smooth'});
    }catch(err){
      setError((err as Error).message);
    }finally{
      setSending(false);
    }
  }

  function resetForm(){
    idemKey.current=requestId();
    setSubmitted(null);
    setName('');
    setPhone('');
    setOrganization('');
    setEmail('');
    setNote('');
    setError('');
  }

  return (
    <div className="voucher-page">
      <header className="voucher-header">
        <div className="voucher-header-inner">
          <a className="voucher-brand" href="/">
            <span className="voucher-brand-mark"><Flower2 size={20} strokeWidth={1.6}/></span>
            <span>{shop.shopName||'Hoa Lan'}</span>
          </a>
          <a className="voucher-back-link" href="/">
            <Store size={15}/>
            <span>Xem mẫu chậu lan</span>
          </a>
        </div>
      </header>

      {submitted?(
        <main className="voucher-shell" style={{gridTemplateColumns:'1fr'}}>
          <section className="voucher-success-card" aria-live="polite">
            <div className="voucher-success-icon"><CheckCircle2 size={24}/></div>
            <h1>Đã nhận đăng ký nhận voucher</h1>
            <p>Cửa hàng sẽ xem nhu cầu của bạn, duyệt hạng ưu đãi phù hợp và gửi mã voucher cá nhân trực tiếp qua Zalo hoặc số điện thoại bạn đã đăng ký.</p>
            <div className="voucher-success-code">
              <div>
                <small>Mã hồ sơ đăng ký</small>
                <strong>{submitted.code}</strong>
              </div>
              <span style={{fontSize:12,color:'#4c6b50'}}>Đang chờ cửa hàng cấp mã voucher</span>
            </div>
            <dl className="voucher-summary-dl">
              <div><dt>Nhóm khách hàng</dt><dd>{voucherCustomerGroups[submitted.customerGroup]}</dd></div>
              <div><dt>Người liên hệ</dt><dd>{submitted.name}</dd></div>
              <div><dt>Số điện thoại / Zalo</dt><dd>{submitted.phone}</dd></div>
              {submitted.organization&&<div><dt>Đơn vị / công ty</dt><dd>{submitted.organization}</dd></div>}
              <div><dt>Nhu cầu dự kiến</dt><dd>{submitted.desiredAmount!=null?money(submitted.desiredAmount):submitted.budgetLabel}</dd></div>
            </dl>
            <ContactActions shop={shop} code={submitted.code} compact/>
            <div className="voucher-success-actions">
              <a className="voucher-btn-primary" href="/">Xem các mẫu chậu hoa lan</a>
              <button type="button" className="voucher-btn-secondary" onClick={resetForm}>Đăng ký thêm thông tin khác</button>
            </div>
          </section>
        </main>
      ):(
        <main className="voucher-shell">
          <section>
            <div className="voucher-intro">
              <span className="voucher-eyebrow"><Gift size={15}/>Chương trình ưu đãi voucher</span>
              <h1>Đăng ký nhận mã voucher ưu đãi đặt hoa lan</h1>
              <p>Để lại thông tin liên hệ và mức ngân sách dự kiến. Cửa hàng sẽ duyệt và cấp mã voucher riêng tương ứng gửi qua Zalo hoặc điện thoại cho bạn.</p>
              {highlighted&&(
                <div className="voucher-highlight-banner">
                  <small>Bạn đang mở từ chương trình</small>
                  <strong>{highlighted.name}</strong>
                  <span>{formatBenefitSummary(highlighted)} · {formatOrderRange(highlighted.minOrderAmount,highlighted.maxOrderAmount)}</span>
                </div>
              )}
            </div>

            <form className="voucher-form-card" onSubmit={onSubmit}>
              <h2>Thông tin đăng ký</h2>
              <p className="voucher-form-lead">Điền ngắn gọn thông tin liên hệ bên dưới — áp dụng cho cả khách cá nhân, doanh nghiệp và đối tác đại lý.</p>

              <span className="voucher-section-label">Bạn thuộc nhóm khách hàng nào?</span>
              <div className="voucher-group-grid" role="radiogroup" aria-label="Nhóm khách hàng">
                {voucherCustomerGroupOrder.map(key=>(
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={customerGroup===key}
                    className={'voucher-group-btn'+(customerGroup===key?' active':'')}
                    onClick={()=>setCustomerGroup(key)}
                  >
                    <strong>{voucherCustomerGroups[key]}</strong>
                    <small>{groupHints[key]}</small>
                  </button>
                ))}
              </div>

              <div className="voucher-fields">
                <div className="voucher-field-row">
                  <label>
                    Họ tên người liên hệ
                    <input
                      name="name"
                      required
                      maxLength={150}
                      autoComplete="name"
                      placeholder="Ví dụ: Nguyễn Minh Anh"
                      value={name}
                      onChange={e=>setName(e.target.value)}
                    />
                  </label>
                  <label>
                    Số điện thoại / Zalo
                    <input
                      name="phone"
                      type="tel"
                      required
                      maxLength={30}
                      autoComplete="tel"
                      pattern={phonePattern}
                      placeholder="Số nhận mã voucher"
                      value={phone}
                      onChange={e=>setPhone(e.target.value)}
                    />
                  </label>
                </div>

                <div className="voucher-field-row">
                  <label>
                    <span>Tên đơn vị / công ty / cửa hàng <span className="opt">(tùy chọn)</span></span>
                    <input
                      name="organization"
                      maxLength={200}
                      autoComplete="organization"
                      placeholder={customerGroup==='individual'?'Bỏ trống nếu đặt cá nhân':customerGroup==='partner'?'Tên cửa hàng hoặc đại lý':'Tên công ty, tổ chức'}
                      value={organization}
                      onChange={e=>setOrganization(e.target.value)}
                    />
                  </label>
                  <label>
                    <span>Email <span className="opt">(tùy chọn)</span></span>
                    <input
                      name="email"
                      type="email"
                      maxLength={254}
                      autoComplete="email"
                      placeholder="Nhận báo giá hoặc hóa đơn nếu cần"
                      value={email}
                      onChange={e=>setEmail(e.target.value)}
                    />
                  </label>
                </div>

                <div className="voucher-budget-block">
                  <span className="voucher-section-label">Mức nhu cầu dự kiến (theo ngân sách)</span>
                  <div className="voucher-preset-grid" aria-label="Chọn nhanh mức ngân sách">
                    {voucherBudgetPresets.map(p=>(
                      <button
                        key={p.id}
                        type="button"
                        className={'voucher-preset-btn'+(selectedPreset===p.id?' active':'')}
                        onClick={()=>pickPreset(p)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <label>
                    <span>Hoặc tự nhập số tiền dự kiến (đồng) <span className="opt">(có thể sửa lại con số gợi ý)</span></span>
                    <input
                      name="desiredAmount"
                      inputMode="numeric"
                      placeholder="Ví dụ: 3.500.000"
                      value={amountInput}
                      onChange={e=>{
                        setSelectedPreset('');
                        setAmountInput(formatDigitsInput(e.target.value));
                        setError('');
                      }}
                    />
                    {parsedAmount!=null&&<span className="voucher-amount-hint">Mức dự kiến đã nhập: {money(parsedAmount)}</span>}
                  </label>
                </div>

                <label>
                  <span>Ghi chú thêm về nhu cầu <span className="opt">(tùy chọn)</span></span>
                  <textarea
                    name="note"
                    maxLength={1000}
                    rows={3}
                    placeholder="Ví dụ: tặng khai trương, quà biếu đối tác, nhập sỉ theo đợt hoặc thời gian dự kiến đặt…"
                    value={note}
                    onChange={e=>setNote(e.target.value)}
                  />
                </label>
              </div>

              {error&&<p className="voucher-error" role="alert">{error}</p>}

              <button type="submit" className="voucher-submit-btn" disabled={sending}>
                {sending?<><LoaderCircle size={17} className="spin"/>Đang gửi đăng ký…</>:'Đăng ký nhận mã voucher'}
              </button>
              <p className="voucher-submit-note">Mỗi khách hàng được duyệt sẽ nhận 1 mã voucher cá nhân riêng để dùng khi đặt hoa.</p>
            </form>
          </section>

          <aside className="voucher-tiers-aside" aria-label="Các hạng voucher hiện có">
            <h2>Các hạng voucher đang áp dụng</h2>
            <p>Cửa hàng dựa theo nhu cầu thực tế bạn đăng ký để duyệt và cấp đúng hạng ưu đãi phù hợp nhất.</p>
            <div className="voucher-tier-list">
              {voucherTypes.map(vt=>(
                <article key={vt.id} className={'voucher-tier-item'+(highlighted?.id===vt.id?' highlighted':'')}>
                  <div className="voucher-tier-head">
                    <h3>{vt.name}</h3>
                    <span className="voucher-tier-groups">{vt.customerGroups.map(g=>voucherCustomerGroups[g]).join(' · ')}</span>
                  </div>
                  <div className="voucher-tier-value">{formatBenefitSummary(vt)}</div>
                  <div className="voucher-tier-cond">{formatOrderRange(vt.minOrderAmount,vt.maxOrderAmount)}</div>
                  {vt.description&&<div className="voucher-tier-extra">{vt.description}</div>}
                </article>
              ))}
            </div>
            <div className="voucher-aside-contact">
              <ContactActions shop={shop} compact/>
            </div>
          </aside>
        </main>
      )}
    </div>
  );
}
