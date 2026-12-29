import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {database,closeDatabase} from '../lib/db';
import * as shop from '../lib/shop';
import {suggestVoucherTypes,effectiveVoucherStatus,findNearestBudgetTier,normalizeVoucherEventConfig,formatBenefitSummary,calculateVoucherDiscount} from '../lib/shared/vouchers.cjs';

const require=createRequire(import.meta.url);
const PostgresStore=require('../../postgres-store.js');

async function temporary(t:any){
  const dir=await mkdtemp(path.join(os.tmpdir(),'orchid-voucher-'));
  process.env.SHOP_DB_DIR=dir;
  process.env.ADMIN_INITIAL_PASSWORD='1111';
  t.after(async()=>{await closeDatabase();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('orchid-voucher-'))await rm(dir,{recursive:true,force:true});});
}

test('Trang /event/voucher ẩn bảng hạng voucher, cho admin soạn cấp độ chậu lan, đăng ký không phân nhóm và đề xuất theo số tiền',async t=>{
  await temporary(t);

  // 1. Public event page never leaks internal voucherTypes/discount brackets; returns 4 default orchid showcase tiers
  const pub=await shop.publicVoucherEvent('vc_doanh_nghiep');
  assert.equal((pub as any).voucherTypes,undefined);
  assert.equal(pub.hasInviteCard,true);
  assert.equal(pub.sourceVoucherTypeId,'vc_doanh_nghiep');
  assert.equal(pub.eventConfig.brandName,'Van Orchids');
  assert.equal(pub.eventConfig.tiers.length,4);
  assert.equal(pub.eventConfig.tiers[0].minAmount,1000000);
  assert.equal(pub.eventConfig.tiers[0].maxAmount,1800000);
  assert.equal(pub.eventConfig.tiers[1].minAmount,1800000);
  assert.equal(pub.eventConfig.tiers[1].maxAmount,5000000);
  assert.equal(pub.eventConfig.tiers[3].minAmount,15000000);
  assert.equal(pub.eventConfig.tiers[3].maxAmount,null);

  // Backward compatibility: legacy tier objects with only `amount` + `priceLabel` normalize into ranges
  const legacyNorm=normalizeVoucherEventConfig({
    tiers:[
      {id:'tier_compact',title:'Chậu nhỏ',priceLabel:'1 – 1,8 triệu',amount:1500000,active:true},
      {id:'custom_open',title:'Đơn lớn',priceLabel:'Từ 20 triệu trở lên',amount:25000000,active:true},
      {id:'custom_mid',title:'Đơn vừa',priceLabel:'2,5 – 4 triệu',amount:3000000,active:true}
    ]
  });
  assert.equal(legacyNorm.tiers[0].minAmount,1000000);
  assert.equal(legacyNorm.tiers[0].maxAmount,1800000);
  assert.equal(legacyNorm.tiers[1].minAmount,20000000);
  assert.equal(legacyNorm.tiers[1].maxAmount,null);
  assert.equal(legacyNorm.tiers[2].minAmount,2500000);
  assert.equal(legacyNorm.tiers[2].maxAmount,4000000);

  // Admin edits event page content, shared shopLogo & orchid showcase tiers with ranges
  await assert.rejects(()=>shop.saveVoucherEventConfig({
    brandName:'Van Orchids',
    headline:'Voucher dành cho bạn',
    tiers:[{id:'bad',title:'Sai khoảng',priceLabel:'5 – 2 triệu',minAmount:5000000,maxAmount:2000000,active:true}]
  }),/lớn hơn hoặc bằng/);

  const updatedConfig=await shop.saveVoucherEventConfig({
    brandName:'Van Orchids Atelier',
    shopLogo:'/images/white.webp',
    eyebrow:'Lời mời đặc quyền',
    headline:'Chọn dáng lan mong muốn',
    subtitle:'Chuyên viên sẽ gửi mã ưu đãi riêng qua Zalo.',
    heroImage:'/images/white.webp',
    tiers:[
      {id:'t_1',title:'Chậu bàn trà 5 cành',priceLabel:'1,5 – 2,5 triệu',minAmount:1500000,maxAmount:2500000,orchidSummary:'Hồ điệp trắng 5 cành chậu gốm',img:'/images/voucher/tier-compact.jpg',active:true},
      {id:'t_2',title:'Chậu sảnh VIP 18 cành',priceLabel:'8 – 15 triệu',minAmount:8000000,maxAmount:15000000,orchidSummary:'Hồ điệp ghép lũa cao cấp',img:'/images/voucher/tier-vip.jpg',active:true},
      {id:'t_hidden',title:'Ẩn tạm',priceLabel:'Từ 20 triệu trở lên',minAmount:20000000,maxAmount:null,orchidSummary:'',img:'',active:false}
    ]
  });
  assert.equal(updatedConfig.tiers.length,3);
  assert.equal(updatedConfig.tiers[0].minAmount,1500000);
  assert.equal(updatedConfig.tiers[0].maxAmount,2500000);
  assert.equal(updatedConfig.tiers[2].maxAmount,null);
  const pubAfter=await shop.publicVoucherEvent();
  assert.equal(pubAfter.eventConfig.brandName,'Van Orchids Atelier');
  assert.equal(pubAfter.shop.shopLogo,'/images/white.webp');
  assert.equal((await shop.publicCatalog()).shop.shopLogo,'/images/white.webp');
  assert.equal(pubAfter.eventConfig.tiers.length,2); // only active tiers shown to customer

  // 2. Customer registers WITHOUT customerGroup (no self-classification required) + idempotency
  const regCorp=await shop.createVoucherRegistration({
    idempotencyKey:'idem-corp-1',
    name:'Nguyễn Minh Anh',
    phone:'0912 345 678',
    organization:'Công ty ABC',
    email:'anh@abc.vn',
    desiredAmount:25000000,
    budgetLabel:'Quà tặng doanh nghiệp (Từ 15 triệu trở lên)',
    note:'Đặt 15 chậu quà tặng đối tác',
    sourceChannel:'thiep-in',
    sourceVoucherTypeId:'vc_doanh_nghiep'
  });
  assert.match(regCorp.code,/^DK-\d{8}-[A-F0-9]{5}$/);
  const regCorpRetry=await shop.createVoucherRegistration({
    idempotencyKey:'idem-corp-1',
    name:'Nguyễn Minh Anh',
    phone:'0912 345 678',
    organization:'Công ty ABC',
    email:'anh@abc.vn',
    desiredAmount:25000000,
    budgetLabel:'Quà tặng doanh nghiệp (Từ 15 triệu trở lên)',
    note:'Đặt 15 chậu quà tặng đối tác',
    sourceChannel:'thiep-in',
    sourceVoucherTypeId:'vc_doanh_nghiep'
  });
  assert.equal(regCorpRetry.id,regCorp.id);
  await assert.rejects(()=>shop.createVoucherRegistration({
    idempotencyKey:'idem-corp-1',
    name:'Khác',
    phone:'0900000001',
    desiredAmount:1500000
  }),/nội dung khác/);

  const regMid=await shop.createVoucherRegistration({
    idempotencyKey:'idem-mid-1',
    name:'Trần Quốc Bảo',
    phone:'0988777666',
    desiredAmount:8000000,
    budgetLabel:'Chậu nghệ thuật VIP (5 – 15 triệu)',
    sourceChannel:'zalo'
  });
  const regSmall=await shop.createVoucherRegistration({
    idempotencyKey:'idem-small-1',
    name:'Lê Thu Hà',
    phone:'0901234567',
    desiredMinAmount:1000000,
    desiredMaxAmount:1800000,
    budgetLabel:'1 – 1,8 triệu · Chậu tinh gọn để bàn',
    sourceChannel:'facebook'
  });
  const regDup=await shop.createVoucherRegistration({
    idempotencyKey:'idem-corp-dup',
    name:'Nguyễn Minh Anh (Lần 2)',
    phone:'0912345678',
    desiredMinAmount:1800000,
    desiredMaxAmount:5000000,
    budgetLabel:'1,8 – 5 triệu · Chậu tặng & khai trương',
    sourceChannel:'zalo'
  });

  // 3. Auto-recommendation by budget RANGE and nearest SINGLE price
  const ov1=await shop.adminVoucherOverview({regStatus:'pending'});
  assert.equal(ov1.types.length,5);
  assert.equal(ov1.counts.pendingRegistrations,4);
  const foundCorp=ov1.registrations.find(r=>r.id===regCorp.id)!;
  const foundMid=ov1.registrations.find(r=>r.id===regMid.id)!;
  const foundSmall=ov1.registrations.find(r=>r.id===regSmall.id)!;
  const foundDup=ov1.registrations.find(r=>r.id===regDup.id)!;
  assert.equal(foundCorp.suggestedTypeId,'vc_doanh_nghiep');
  assert.equal(foundMid.suggestedTypeId,'vc_vip');
  assert.equal(foundMid.nearestTier?.id,'t_2');
  assert.equal(foundSmall.suggestedTypeId,'vc_khoi_dong');
  assert.equal(foundSmall.desiredRangeText,'1.000.000 – 1.800.000 đ');
  assert.equal(foundDup.suggestedTypeId,'vc_khach_le');
  assert.equal(foundDup.desiredRangeText,'1.800.000 – 5.000.000 đ');
  assert.ok(foundDup.suggestedOptions.some(o=>o.id==='vc_ctv_dai_ly'));
  assert.equal(foundDup.phoneHistory.priorRegistrations,1);
  assert.ok(foundMid.suggestedOptions.length>=1);

  const adminCat=await shop.adminCatalog();
  assert.equal(adminCat.overview.pendingVouchers,4);

  // 4. Admin creates a custom voucher type & can override recommendation when approving
  const customType=await shop.saveVoucherType({
    id:'vc_tet_special',
    name:'Voucher Tri ân Tết',
    codePrefix:'TET',
    customerGroups:['individual','organization','partner'],
    benefitLabel:'Giảm trực tiếp',
    discountMin:400000,
    discountMax:800000,
    extraNote:'Tặng thiệp chúc mừng',
    minOrderAmount:2000000,
    maxOrderAmount:10000000,
    validDays:45,
    description:'Áp dụng mùa Tết',
    active:true,
    sortOrder:6
  });
  assert.equal(customType.id,'vc_tet_special');

  const issuedCorp=await shop.issueVoucher({
    registrationId:regCorp.id,
    voucherTypeId:'vc_doanh_nghiep',
    benefitOverride:'Giảm trực tiếp 3.000.000 đ',
    expiresAt:'2099-12-31',
    adminNote:'Đã xác nhận qua Zalo'
  });
  assert.match(issuedCorp.code,/^VO-DN-[A-Z0-9]{6}$/);
  assert.equal(issuedCorp.effectiveStatus,'unused');
  assert.equal(issuedCorp.benefitSummary,'Giảm trực tiếp 3.000.000 đ');

  await assert.rejects(()=>shop.issueVoucher({registrationId:regCorp.id,voucherTypeId:'vc_doanh_nghiep'}),/đã được cấp mã/);

  const issuedSmall=await shop.issueVoucher({
    registrationId:regSmall.id,
    voucherTypeId:'vc_tet_special',
    expiresAt:'2020-01-01',
    adminNote:'Cấp hạn cũ để kiểm tra hết hiệu lực'
  });
  assert.equal(issuedSmall.effectiveStatus,'expired');

  await shop.rejectVoucherRegistration(regMid.id,{adminNote:'Trùng thông tin'});

  const issuedDirect=await shop.issueVoucher({
    voucherTypeId:'vc_vip',
    customerName:'Phạm Hữu Dũng',
    customerPhone:'0933 222 111',
    customerEmail:'dung@example.vn',
    customCode:'VO-VIP-DUNG01',
    adminNote:'Khách quen tại cửa hàng'
  });
  // Admin can fix customer typo on issued voucher + mark used
  const usedDirect=await shop.updateIssuedVoucher(issuedDirect.id,{status:'used',customerName:'Phạm Hữu Dũng (VIP)',customerPhone:'0933 222 119',usedOrderCode:'HL-20261229-999999'});
  assert.equal(usedDirect.effectiveStatus,'used');
  assert.equal(usedDirect.customerPhone,'0933 222 119');
  assert.equal(usedDirect.customerEmail,'dung@example.vn');
  assert.ok(usedDirect.usedAt);

  // Deleting a voucher type preserves issued snapshots & duplicate phone history shows prior issued voucher
  await shop.deleteVoucherType('vc_tet_special');
  const afterDelete=await shop.adminVoucherOverview();
  assert.equal(afterDelete.types.some(x=>x.id==='vc_tet_special'),false);
  assert.equal(afterDelete.issued.find(v=>v.id===issuedSmall.id)!.voucherTypeName,'Voucher Tri ân Tết');
  const dupAfterIssue=afterDelete.registrations.find(r=>r.id===regDup.id)!;
  assert.equal(dupAfterIssue.phoneHistory.priorVouchers.length,1);
  assert.equal(dupAfterIssue.phoneHistory.priorVouchers[0].code,issuedCorp.code);
  const approvedCorpReg=afterDelete.registrations.find(r=>r.id===regCorp.id)!;
  assert.ok(approvedCorpReg.issuedVoucher?.orderRangeText.includes('10.000.000'));

  // 5. Sale read-only lookup via PostgresStore (search-first privacy guard!)
  const db=await database();
  const store=await PostgresStore.open({db,requireImport:false});

  // Empty or too-short query must NOT dump customer list
  const emptyLookup=await store.lookupVouchers({q:'',status:'all'});
  assert.equal(emptyLookup.queryRequired,true);
  assert.equal(emptyLookup.items.length,0);
  assert.deepEqual(emptyLookup.counts,{all:3,unused:1,used:1,expired:1});
  assert.equal((await store.lookupVouchers({q:'ab'})).items.length,0);

  const byCode=await store.lookupVouchers({q:issuedCorp.code.toLowerCase().replace(/-/g,'')});
  assert.equal(byCode.queryRequired,false);
  assert.equal(byCode.items.length,1);
  assert.equal(byCode.items[0].effectiveStatus,'unused');
  assert.equal((byCode.items[0] as any).adminNote,undefined);
  assert.equal((byCode.items[0] as any).customerGroup,undefined);

  const byName=await store.lookupVouchers({q:'nguyen minh anh'});
  assert.equal(byName.items.length,1);

  const byPhone=await store.lookupVouchers({q:'0933222119'});
  assert.equal(byPhone.items.length,1);
  assert.equal(byPhone.items[0].effectiveStatus,'used');

  const expiredByQuery=await store.lookupVouchers({q:'le thu ha',status:'expired'});
  assert.equal(expiredByQuery.items.length,1);
  assert.equal(expiredByQuery.items[0].code,issuedSmall.code);
  assert.equal(effectiveVoucherStatus({status:'revoked',expiresAt:null}),'expired');

  const sug=suggestVoucherTypes(ov1.types,{desiredAmount:8000000});
  assert.equal(sug.recommended?.type.id,'vc_vip');

  // Open-ended range [15M, null] -> vc_doanh_nghiep
  const sugOpen=suggestVoucherTypes(ov1.types,{desiredMinAmount:15000000,desiredMaxAmount:null});
  assert.equal(sugOpen.recommended?.type.id,'vc_doanh_nghiep');

  // Single price OUTSIDE all ranges picks the strictly nearest voucher tier
  const sugLow=suggestVoucherTypes(ov1.types,{desiredAmount:800000});
  assert.equal(sugLow.recommended?.type.id,'vc_khoi_dong');
  assert.equal(sugLow.recommended?.distance,200000);
  const sugHigh=suggestVoucherTypes(ov1.types,{desiredAmount:150000000});
  assert.equal(sugHigh.recommended?.type.id,'vc_doanh_nghiep');
  assert.equal(sugHigh.recommended?.distance,50000000);

  // Gap test between two non-overlapping voucher ranges: nearest distance wins (no upper/lower bias)
  const gapTypes=[
    {...ov1.types[0],id:'t_low',minOrderAmount:1000000,maxOrderAmount:2000000},
    {...ov1.types[3],id:'t_high',minOrderAmount:5000000,maxOrderAmount:10000000}
  ];
  assert.equal(suggestVoucherTypes(gapTypes,{desiredAmount:4900000}).recommended?.type.id,'t_high');
  assert.equal(suggestVoucherTypes(gapTypes,{desiredAmount:2200000}).recommended?.type.id,'t_low');

  // Nearest showcase tier helper for custom typed prices
  assert.equal(findNearestBudgetTier(pub.eventConfig.tiers,800000)?.tier.id,'tier_compact');
  assert.equal(findNearestBudgetTier(pub.eventConfig.tiers,800000)?.exact,false);
  assert.equal(findNearestBudgetTier(pub.eventConfig.tiers,4500000)?.tier.id,'tier_family');
  assert.equal(findNearestBudgetTier(pub.eventConfig.tiers,4500000)?.exact,true);
  assert.equal(findNearestBudgetTier(pub.eventConfig.tiers,25000000)?.tier.id,'tier_corporate');

  // 6. Percent & Combo voucher types + programName + Sale calculator verification
  const pctType=await shop.saveVoucherType({
    id:'vc_pct_10',
    name:'Voucher Khai trương 10%',
    programName:'Khai trương Tháng 12',
    codePrefix:'KT',
    customerGroups:['individual','organization','partner'],
    discountKind:'percent',
    benefitLabel:'Giảm',
    percentMin:10,
    percentMax:10,
    maxDiscountAmount:500000,
    minOrderAmount:1000000,
    maxOrderAmount:20000000,
    validDays:30,
    description:'Áp dụng 1 lần/đơn, không cộng dồn khuyến mãi khác.',
    active:true,
    sortOrder:7
  });
  assert.equal(pctType.discountKind,'percent');
  assert.equal(formatBenefitSummary(pctType),'Giảm 10% (tối đa 500.000 đ)');

  const comboType=await shop.saveVoucherType({
    id:'vc_combo_gift',
    name:'Voucher Tặng Combo Phụ Kiện',
    programName:'Tri ân Khách Quen',
    codePrefix:'CB',
    customerGroups:['individual','organization','partner'],
    discountKind:'combo',
    benefitLabel:'Ưu đãi combo',
    comboBenefit:'Miễn phí giao nội thành & tặng combo lá phụ trang trí',
    discountMin:0,
    discountMax:0,
    minOrderAmount:1500000,
    maxOrderAmount:null,
    validDays:30,
    description:'Áp dụng cho chậu từ 1,5 triệu trở lên.',
    active:true,
    sortOrder:8
  });
  assert.equal(comboType.discountKind,'combo');
  assert.equal(formatBenefitSummary(comboType),'Miễn phí giao nội thành & tặng combo lá phụ trang trí');

  await assert.rejects(()=>shop.saveVoucherType({
    id:'vc_bad_pct',name:'Sai %',codePrefix:'BP',customerGroups:['individual'],discountKind:'percent',percentMin:0,percentMax:0
  }),/lớn hơn 0%/);

  const issuedPct=await shop.issueVoucher({
    voucherTypeId:'vc_pct_10',
    customerName:'Hoàng Gia Khánh',
    customerPhone:'0977111222',
    customCode:'VO-KT-TEST10'
  });
  const issuedCombo=await shop.issueVoucher({
    voucherTypeId:'vc_combo_gift',
    customerName:'Ngô Lan Anh',
    customerPhone:'0966333444',
    customCode:'VO-CB-GIFT01'
  });

  // Lookup exposes programName, discountKind, percent/cap, comboBenefit & description for Sale
  const pctLookup=await store.lookupVouchers({q:'VO-KT-TEST10'});
  assert.equal(pctLookup.items.length,1);
  assert.equal(pctLookup.items[0].programName,'Khai trương Tháng 12');
  assert.equal(pctLookup.items[0].discountKind,'percent');
  assert.equal(pctLookup.items[0].maxDiscountAmount,500000);
  assert.match(pctLookup.items[0].description,/không cộng dồn/);

  // Discount calculation: percent with cap, below minimum, unassigned, used, and combo gift-only
  const calcUnder=calculateVoucherDiscount(pctLookup.items[0],800000);
  assert.equal(calcUnder.eligible,false);
  assert.match(calcUnder.reason,/còn thiếu 200\.000 đ/);

  const calcCapped=calculateVoucherDiscount(pctLookup.items[0],8000000);
  assert.equal(calcCapped.eligible,true);
  assert.equal(calcCapped.discountMin,500000);
  assert.equal(calcCapped.finalMin,7500000);

  const calcUnassigned=calculateVoucherDiscount({...pctLookup.items[0],customerName:'',customerPhone:''},3000000);
  assert.equal(calcUnassigned.eligible,false);
  assert.match(calcUnassigned.reason,/chưa được gán/);

  const comboLookup=await store.lookupVouchers({q:'VO-CB-GIFT01'});
  const calcCombo=calculateVoucherDiscount(comboLookup.items[0],2500000);
  assert.equal(calcCombo.eligible,true);
  assert.equal(calcCombo.isGiftOnly,true);
  assert.equal(calcCombo.discountMin,0);
  assert.equal(calcCombo.finalMin,2500000);

  // Sale saves a quote with an assigned voucher (server verifies & attaches voucher breakdown)
  const cat=await store.read('catalog.json');
  const flower=cat.products.find((p:any)=>p.f==='lan'&&p.active);
  assert.ok(flower);
  const quotePayload={
    revision:cat.revision,
    customer:'Hoàng Gia Khánh',
    name:'Chậu khai trương có voucher',
    note:'',
    markup:cat.settings.markup,
    round:cat.settings.round,
    cong:{mode:'canh',qty:10,price:cat.settings.laborPerPlant,auto:true},
    lines:{lan:[{lid:flower.id,qty:10}],chau:[],tt:[],go:[],decor:[],base:[]},
    voucherCode:'VO-KT-TEST10'
  };
  const savedQuote=await store.createQuote(quotePayload);
  assert.equal(savedQuote.voucher.code,'VO-KT-TEST10');
  assert.equal(savedQuote.voucher.customerName,'Hoàng Gia Khánh');
  assert.equal(savedQuote.voucher.programName,'Khai trương Tháng 12');
  assert.ok(savedQuote.voucher.discountMin>0);
  assert.equal(savedQuote.voucher.finalSellMin,Math.max(0,(savedQuote.sellMin??savedQuote.sell)-savedQuote.voucher.discountMax));

  // Used or expired vouchers cannot be applied when saving a quote
  await assert.rejects(()=>store.createQuote({...quotePayload,voucherCode:issuedDirect.code}),/đã được sử dụng/);
  await assert.rejects(()=>store.createQuote({...quotePayload,voucherCode:issuedSmall.code}),/hết hiệu lực/);
  await assert.rejects(()=>store.createQuote({...quotePayload,voucherCode:'VO-NO-EXIST'}),/Không tìm thấy/);
});
