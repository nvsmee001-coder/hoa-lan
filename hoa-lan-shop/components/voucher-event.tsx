'use client';

import {useRef,useState} from 'react';
import {Check,CheckCircle2,Flower2,LoaderCircle,Store} from 'lucide-react';
import {api,money,requestId} from '@/lib/client';
import {phonePattern} from '@/lib/contact-validation';
import {ContactActions} from './contact-actions';
import {findNearestBudgetTier,type VoucherEventConfig,type VoucherShowcaseTier} from '@/lib/shared/vouchers.cjs';
import './customer-journey.css';
import './voucher-event.css';

type EventShop={shopName:string;shopLogo?:string;tagline:string;phone:string;zaloPhone?:string;contactHours?:string};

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

function TierBackground({src,alt}:{src:string;alt:string}){
  const [failed,setFailed]=useState(false);
  if(!src||failed)return null;
  return <img className="vo-tier-bg" src={src} alt={alt} loading="lazy" onError={()=>setFailed(true)}/>;
}

export function VoucherEventClient({
  shop,
  eventConfig,
  sourceVoucherTypeId,
  sourceChannel
}:{
  shop:EventShop;
  eventConfig:VoucherEventConfig;
  hasInviteCard?:boolean;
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
  const [bgFailed,setBgFailed]=useState(false);
  const [logoFailed,setLogoFailed]=useState(false);
  const [submitted,setSubmitted]=useState<{code:string;name:string;phone:string;organization:string;email:string;desiredAmount:number|null;budgetLabel:string}|null>(null);
  const idemKey=useRef(requestId());

  const selectedTier:VoucherShowcaseTier|null=eventConfig.tiers.find(t=>t.id===selectedTierId)||null;
  const customAmount=parseAmountInput(customAmountInput);
  const nearestMatch=customAmount!=null&&customAmount>0?findNearestBudgetTier(eventConfig.tiers,customAmount):null;
  const effectiveAmount=customAmount!=null?customAmount:(selectedTier?selectedTier.amount:null);
  const effectiveMinAmount=customAmount!=null?customAmount:(selectedTier?selectedTier.minAmount:null);
  const effectiveMaxAmount=customAmount!=null?customAmount:(selectedTier?selectedTier.maxAmount:null);
  const effectiveLabel=customAmount!=null
    ? (nearestMatch?money(customAmount)+' · Gần tầm '+nearestMatch.tier.priceLabel:money(customAmount))
    : selectedTier
      ? selectedTier.priceLabel+' · '+selectedTier.title
      : '';
  const submitBudgetLabel=customAmount!=null
    ? (nearestMatch?(nearestMatch.exact?'Thuộc tầm ':'Gần tầm ')+nearestMatch.tier.priceLabel+' · '+nearestMatch.tier.title:'')
    : selectedTier
      ? selectedTier.priceLabel+' · '+selectedTier.title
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
      setError('Vui lòng chọn một mốc ngân sách hoặc nhập số tiền dự kiến của bạn.');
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
        desiredMinAmount:effectiveMinAmount,
        desiredMaxAmount:effectiveMaxAmount,
        budgetLabel:submitBudgetLabel,
        note:note.trim(),
        sourceChannel:sourceChannel||'direct',
        sourceVoucherTypeId:sourceVoucherTypeId||''
      });
      setSubmitted({
        code:result.code,
        name:name.trim(),
        phone:phone.trim(),
        organization:organization.trim(),
        email:email.trim(),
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
    setSelectedTierId('');
    setCustomAmountInput('');
    setName('');
    setPhone('');
    setOrganization('');
    setEmail('');
    setNote('');
    setError('');
  }

  const brandLabel=eventConfig.brandName||'Van Orchids';
  const pageTitle=eventConfig.headline||'Voucher dành cho bạn';
  const backdropSrc=eventConfig.heroImage||'/images/white.webp';
  const logoSrc=!logoFailed&&shop.shopLogo?shop.shopLogo:'';
  const tierCount=eventConfig.tiers.length;
  const tierDensity=tierCount>=7?'many':tierCount>=5?'medium':'compact';
  const isOddGrid=tierCount>=3&&tierCount%2===1;

  return (
    <div className="vo-page">
      <div className="vo-bg" aria-hidden="true">
        {backdropSrc&&!bgFailed&&(
          <img
            className="vo-bg-img"
            src={backdropSrc}
            alt=""
            onError={()=>setBgFailed(true)}
          />
        )}
        <div className="vo-bg-veil"/>
      </div>

      <div className="vo-layer">
        <header className="vo-header">
          <div className="vo-header-inner">
            <span className="vo-header-spacer" aria-hidden="true"/>
            <a className="vo-brand" href="/" aria-label={brandLabel}>
              {logoSrc?(
                <img className="vo-logo-img" src={logoSrc} alt={brandLabel} onError={()=>setLogoFailed(true)}/>
              ):(
                <Flower2 size={21} strokeWidth={1.55}/>
              )}
              <span className="vo-brand-text">{brandLabel}</span>
            </a>
            <a className="vo-store-link" href="/">
              <Store size={15}/>
              <span>Xem mẫu chậu lan</span>
            </a>
          </div>
        </header>

        <main className="vo-container">
          <div className="vo-title-bar">
            <h1>{pageTitle}</h1>
            <span className="vo-title-accent" aria-hidden="true"/>
          </div>

          {submitted?(
            <section className="vo-success-wrap" aria-live="polite">
              <div className="vo-success-head">
                <CheckCircle2 className="vo-success-icon" size={28}/>
                <div>
                  <h2>Đã nhận đăng ký nhận voucher</h2>
                  <p>Cửa hàng sẽ duyệt thông tin và gửi <strong>mã voucher riêng (bắt đầu bằng VO-…)</strong> trực tiếp qua Zalo hoặc số <strong>{submitted.phone}</strong> của bạn.</p>
                </div>
              </div>
              <dl className="vo-dl vo-dl-bordered">
                <div><dt>Người liên hệ</dt><dd>{submitted.name}</dd></div>
                <div><dt>Số điện thoại / Zalo</dt><dd>{submitted.phone}</dd></div>
                {submitted.organization&&<div><dt>Đơn vị / công ty</dt><dd>{submitted.organization}</dd></div>}
                {submitted.email&&<div><dt>Email</dt><dd>{submitted.email}</dd></div>}
                <div><dt>Mốc nhu cầu</dt><dd>{submitted.budgetLabel||(submitted.desiredAmount!=null?money(submitted.desiredAmount):'—')}</dd></div>
                <div><dt>Số tiếp nhận hồ sơ</dt><dd className="vo-ref-code">{submitted.code} (chưa phải mã voucher)</dd></div>
              </dl>
              <ContactActions shop={shop} compact/>
              <div className="vo-success-actions">
                <a className="vo-btn-primary" href="/">Xem bộ sưu tập chậu lan</a>
                <button type="button" className="vo-btn-secondary" onClick={resetForm}>Đăng ký thêm</button>
              </div>
            </section>
          ):(
            <form className="vo-workspace" onSubmit={onSubmit}>
              <section aria-labelledby="vo-budget-heading">
                <div className="vo-budget-head">
                  <h2 className="vo-col-title" id="vo-budget-heading">Chọn tầm ngân sách dự kiến</h2>
                  {tierCount>=7&&<span className="vo-scroll-hint">Vuốt hoặc cuộn để xem thêm</span>}
                </div>
                <div className={'vo-tier-grid density-'+tierDensity+(isOddGrid?' odd-last':'')} role="radiogroup" aria-label="Mốc ngân sách dự kiến">
                  {eventConfig.tiers.map(tier=>{
                    const isSelected=selectedTierId===tier.id&&customAmount==null;
                    const isNearest=!isSelected&&nearestMatch?.tier.id===tier.id;
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        className={'vo-tier-tile'+(isSelected?' selected':'')+(isNearest?' nearest':'')}
                        onClick={()=>selectTier(tier)}
                      >
                        <TierBackground src={tier.img} alt={tier.title}/>
                        <span className="vo-tier-scrim" aria-hidden="true"/>
                        {isSelected&&<span className="vo-tier-check" aria-hidden="true"><Check size={14} strokeWidth={2.7}/></span>}
                        <span className="vo-tier-text">
                          <span className="vo-tier-price">{tier.priceLabel}</span>
                          <span className="vo-tier-name">{tier.title}</span>
                          {tier.orchidSummary&&<span className="vo-tier-summary">{tier.orchidSummary}</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="vo-custom-row">
                  <label>
                    <span>Hoặc tự nhập số tiền dự kiến (đồng) <span className="vo-opt">(tùy chọn)</span></span>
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
                  {customAmount!=null&&(
                    <span className="vo-amount-preview">
                      Đã nhập: {money(customAmount)}
                      {nearestMatch&&` · ${nearestMatch.exact?'Thuộc tầm':'Gần nhất với tầm'} ${nearestMatch.tier.priceLabel} (${nearestMatch.tier.title})`}
                    </span>
                  )}
                </div>
              </section>

              <section className="vo-form-col" aria-labelledby="vo-contact-heading">
                <div className="vo-form-head">
                  <h2 className="vo-col-title" id="vo-contact-heading">Thông tin đăng ký nhận voucher</h2>
                  {effectiveLabel&&<span className="vo-recap-text">{effectiveLabel}</span>}
                </div>

                <div className="vo-fields">
                  <div className="vo-field-row">
                    <label>
                      Họ tên
                      <input
                        className="vo-input"
                        name="name"
                        required
                        maxLength={150}
                        autoComplete="name"
                        placeholder="Nguyễn Minh Anh"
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
                        placeholder="Số Zalo hoặc SĐT"
                        value={phone}
                        onChange={e=>setPhone(e.target.value)}
                      />
                    </label>
                  </div>

                  <div className="vo-field-row">
                    <label>
                      <span>Đơn vị / công ty <span className="vo-opt">(tùy chọn)</span></span>
                      <input
                        className="vo-input"
                        name="organization"
                        maxLength={200}
                        autoComplete="organization"
                        placeholder="Nếu đặt cho công ty"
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
                        placeholder="ten@congty.vn"
                        value={email}
                        onChange={e=>setEmail(e.target.value)}
                      />
                    </label>
                  </div>

                  <label>
                    <span>Ghi chú dịp tặng / yêu cầu <span className="vo-opt">(tùy chọn)</span></span>
                    <textarea
                      className="vo-input"
                      name="note"
                      maxLength={1000}
                      rows={2}
                      placeholder="Ví dụ: tặng khai trương, tông trắng hoặc vàng…"
                      value={note}
                      onChange={e=>setNote(e.target.value)}
                    />
                  </label>
                </div>

                {error&&<p className="vo-error" role="alert">{error}</p>}

                <button type="submit" className="vo-submit-btn" disabled={sending}>
                  {sending?<><LoaderCircle size={17} className="spin"/>Đang gửi đăng ký…</>:'Đăng ký nhận voucher'}
                </button>
              </section>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
