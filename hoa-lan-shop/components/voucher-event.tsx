'use client';

import {useRef,useState} from 'react';
import {Check,CheckCircle2,Flower2,Gift,LoaderCircle,Store} from 'lucide-react';
import {api,money,requestId} from '@/lib/client';
import {phonePattern} from '@/lib/contact-validation';
import {ContactActions} from './contact-actions';
import type {VoucherEventConfig,VoucherShowcaseTier} from '@/lib/shared/vouchers.cjs';
import './customer-journey.css';
import './voucher-event.css';

type EventShop={shopName:string;tagline:string;phone:string;zaloPhone?:string;contactHours?:string};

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

function TierPhoto({src,alt}:{src:string;alt:string}){
  const [failed,setFailed]=useState(false);
  if(!src||failed){
    return <div className="vo-tier-media-fallback"><Flower2 size={32} strokeWidth={1.3}/></div>;
  }
  return <img src={src} alt={alt} loading="lazy" onError={()=>setFailed(true)}/>;
}

export function VoucherEventClient({
  shop,
  eventConfig,
  hasInviteCard,
  sourceVoucherTypeId,
  sourceChannel
}:{
  shop:EventShop;
  eventConfig:VoucherEventConfig;
  hasInviteCard:boolean;
  sourceVoucherTypeId:string;
  sourceChannel:string;
}){
  const [selectedTierId,setSelectedTierId]=useState<string>('');
  const [customAmountInput,setCustomAmountInput]=useState<string>('');
  const [name,setName]=useState('');
  const [phone,setPhone]=useState('');
  const [organization,setOrganization]=useState('');
  const [email,setEmail]=useState('');
  const [note,setNote]=useState('');
  const [sending,setSending]=useState(false);
  const [error,setError]=useState('');
  const [heroFailed,setHeroFailed]=useState(false);
  const [submitted,setSubmitted]=useState<{code:string;name:string;phone:string;organization:string;desiredAmount:number|null;budgetLabel:string}|null>(null);
  const idemKey=useRef(requestId());

  const selectedTier:VoucherShowcaseTier|null=eventConfig.tiers.find(t=>t.id===selectedTierId)||null;
  const customAmount=parseAmountInput(customAmountInput);
  const effectiveAmount=customAmount!=null?customAmount:(selectedTier?selectedTier.amount:null);
  const effectiveLabel=customAmount!=null
    ? 'Ngân sách dự kiến '+money(customAmount)
    : selectedTier
      ? selectedTier.title+' ('+selectedTier.priceLabel+')'
      : '';

  function selectTier(tier:VoucherShowcaseTier){
    setSelectedTierId(tier.id);
    setCustomAmountInput('');
    setError('');
  }

  async function onSubmit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(sending)return;
    if(effectiveAmount==null&&!effectiveLabel){
      setError('Vui lòng chọn một dáng chậu lan phía trên hoặc nhập mức ngân sách dự kiến của bạn.');
      return;
    }
    setSending(true);
    setError('');
    try{
      const result=await api<{id:string;code:string}>('event/voucher/register','POST',{
        idempotencyKey:idemKey.current,
        name:name.trim(),
        phone:phone.trim(),
        organization:organization.trim(),
        email:email.trim(),
        desiredAmount:effectiveAmount,
        budgetLabel:effectiveLabel,
        note:note.trim(),
        sourceChannel:sourceChannel||'direct',
        sourceVoucherTypeId:sourceVoucherTypeId||''
      });
      setSubmitted({
        code:result.code,
        name:name.trim(),
        phone:phone.trim(),
        organization:organization.trim(),
        desiredAmount:effectiveAmount,
        budgetLabel:effectiveLabel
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

  const brandLabel=eventConfig.brandName||'Van Orchids';

  return (
    <div className="vo-page">
      <header className="vo-header">
        <div className="vo-header-inner">
          <a className="vo-brand" href="/">
            <span className="vo-brand-emblem"><Flower2 size={18} strokeWidth={1.6}/></span>
            <span className="vo-brand-text">{brandLabel}</span>
          </a>
          <a className="vo-store-link" href="/">
            <Store size={14}/>
            <span>Xem mẫu chậu lan</span>
          </a>
        </div>
      </header>

      {submitted?(
        <main className="vo-container">
          <div className="vo-success-wrap">
            <section className="vo-success-card" aria-live="polite">
              <div className="vo-success-banner">
                <div className="vo-success-badge"><CheckCircle2 size={24}/></div>
                <h1>Cảm ơn bạn đã đăng ký</h1>
                <p>Chuyên viên {brandLabel} đã nhận thông tin nhu cầu của bạn và sẽ gửi mã voucher ưu đãi cá nhân qua Zalo hoặc số điện thoại trong thời gian sớm nhất.</p>
              </div>
              <div className="vo-success-body">
                <div className="vo-code-box">
                  <div>
                    <small>Mã hồ sơ đăng ký</small>
                    <strong>{submitted.code}</strong>
                  </div>
                  <span className="vo-code-status">Đang duyệt gửi mã ưu đãi riêng</span>
                </div>
                <dl className="vo-dl">
                  <div><dt>Người liên hệ</dt><dd>{submitted.name}</dd></div>
                  <div><dt>Số điện thoại / Zalo</dt><dd>{submitted.phone}</dd></div>
                  {submitted.organization&&<div><dt>Đơn vị / công ty</dt><dd>{submitted.organization}</dd></div>}
                  <div><dt>Nhu cầu đã chọn</dt><dd>{submitted.budgetLabel||(submitted.desiredAmount!=null?money(submitted.desiredAmount):'—')}</dd></div>
                </dl>
                <ContactActions shop={shop} code={submitted.code} compact/>
                <div className="vo-success-actions">
                  <a className="vo-btn-primary" href="/">Xem bộ sưu tập chậu lan</a>
                  <button type="button" className="vo-btn-secondary" onClick={resetForm}>Đăng ký thêm nhu cầu khác</button>
                </div>
              </div>
            </section>
          </div>
        </main>
      ):(
        <main className="vo-container">
          <section className="vo-hero">
            {eventConfig.heroImage&&!heroFailed&&(
              <img
                className="vo-hero-img"
                src={eventConfig.heroImage}
                alt={brandLabel}
                onError={()=>setHeroFailed(true)}
              />
            )}
            <div className="vo-hero-scrim"/>
            <div className="vo-hero-content">
              {eventConfig.eyebrow&&<span className="vo-eyebrow">{eventConfig.eyebrow}</span>}
              <h1>{eventConfig.headline}</h1>
              {eventConfig.subtitle&&<p>{eventConfig.subtitle}</p>}
              {hasInviteCard&&(
                <span className="vo-invite-note">
                  <Gift size={14}/>
                  <span>Đã ghi nhận lời mời từ thiệp ưu đãi {brandLabel}</span>
                </span>
              )}
            </div>
          </section>

          <section className="vo-section" aria-labelledby="tier-heading">
            <div className="vo-section-head">
              <h2 id="tier-heading">Chọn tầm chậu lan bạn đang hướng tới</h2>
              <p>Mỗi tầm ngân sách tương ứng với dáng chậu và số lượng cành lan khác nhau. Chạm chọn mẫu gần với nhu cầu của bạn nhất, hoặc nhập số tiền mong muốn ngay bên dưới.</p>
            </div>

            <div className="vo-tier-grid" role="radiogroup" aria-label="Cấp độ chậu lan và ngân sách">
              {eventConfig.tiers.map(tier=>{
                const isSelected=selectedTierId===tier.id&&customAmount==null;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={'vo-tier-card'+(isSelected?' selected':'')}
                    onClick={()=>selectTier(tier)}
                  >
                    <div className="vo-tier-media">
                      <TierPhoto src={tier.img} alt={tier.title}/>
                      <span className="vo-tier-price-tag">{tier.priceLabel}</span>
                      {isSelected&&<span className="vo-tier-check" aria-hidden="true"><Check size={16} strokeWidth={2.5}/></span>}
                    </div>
                    <div className="vo-tier-body">
                      <h3>{tier.title}</h3>
                      {tier.orchidSummary&&<p>{tier.orchidSummary}</p>}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="vo-custom-budget">
              <div className="vo-custom-budget-copy">
                <strong>Hoặc nhập mức ngân sách dự kiến khác</strong>
                <span>Bạn có thể điền con số cụ thể để cửa hàng chuẩn bị phương án chậu lan và ưu đãi sát nhu cầu nhất.</span>
              </div>
              <div className="vo-input-wrap">
                <label>
                  Ngân sách dự kiến (đồng)
                  <input
                    className="vo-input"
                    name="customAmount"
                    inputMode="numeric"
                    placeholder="Ví dụ: 4.500.000"
                    value={customAmountInput}
                    onChange={e=>{
                      setSelectedTierId('');
                      setCustomAmountInput(formatDigitsInput(e.target.value));
                      setError('');
                    }}
                  />
                </label>
                {customAmount!=null&&<span className="vo-amount-preview">Mức dự kiến: {money(customAmount)}</span>}
              </div>
            </div>
          </section>

          <form className="vo-form-card" onSubmit={onSubmit}>
            <div className="vo-form-head">
              <div>
                <h2>Thông tin nhận mã ưu đãi riêng</h2>
                <p>Để lại thông tin liên hệ — mã voucher cá nhân sẽ được gửi trực tiếp qua Zalo hoặc số điện thoại của bạn.</p>
              </div>
              {effectiveLabel&&<div className="vo-selection-recap">{effectiveLabel}</div>}
            </div>

            <div className="vo-fields">
              <div className="vo-field-row">
                <label>
                  Họ tên người liên hệ
                  <input
                    className="vo-input"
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
                    className="vo-input"
                    name="phone"
                    type="tel"
                    required
                    maxLength={30}
                    autoComplete="tel"
                    pattern={phonePattern}
                    placeholder="Số nhận mã ưu đãi"
                    value={phone}
                    onChange={e=>setPhone(e.target.value)}
                  />
                </label>
              </div>

              <div className="vo-field-row">
                <label>
                  <span>Tên công ty / đơn vị <span className="vo-opt">(tùy chọn)</span></span>
                  <input
                    className="vo-input"
                    name="organization"
                    maxLength={200}
                    autoComplete="organization"
                    placeholder="Bỏ trống nếu đặt cá nhân"
                    value={organization}
                    onChange={e=>setOrganization(e.target.value)}
                  />
                </label>
                <label>
                  <span>Email <span className="vo-opt">(tùy chọn)</span></span>
                  <input
                    className="vo-input"
                    name="email"
                    type="email"
                    maxLength={254}
                    autoComplete="email"
                    placeholder="Nhận báo giá hoặc hóa đơn khi cần"
                    value={email}
                    onChange={e=>setEmail(e.target.value)}
                  />
                </label>
              </div>

              <label>
                <span>Dịp tặng hoặc yêu cầu thêm <span className="vo-opt">(tùy chọn)</span></span>
                <textarea
                  className="vo-input"
                  name="note"
                  maxLength={1000}
                  rows={3}
                  placeholder="Ví dụ: tặng khai trương cuối tuần này, thích tông lan trắng hoặc vàng, đặt số lượng nhiều…"
                  value={note}
                  onChange={e=>setNote(e.target.value)}
                />
              </label>
            </div>

            {error&&<p className="vo-error" role="alert">{error}</p>}

            <div className="vo-submit-row">
              <button type="submit" className="vo-submit-btn" disabled={sending}>
                {sending?<><LoaderCircle size={17} className="spin"/>Đang gửi đăng ký…</>:'Đăng ký nhận mã ưu đãi'}
              </button>
              <p className="vo-privacy-note">Thông tin của bạn chỉ dùng để gửi mã ưu đãi riêng và tư vấn mẫu chậu phù hợp.</p>
            </div>
          </form>

          {(shop.phone||shop.zaloPhone)&&(
            <div className="vo-footer-contact">
              <ContactActions shop={shop} compact/>
            </div>
          )}
        </main>
      )}
    </div>
  );
}
