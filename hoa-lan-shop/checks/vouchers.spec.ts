import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {database,closeDatabase} from '../lib/db';
import * as shop from '../lib/shop';
import {suggestVoucherTypes,effectiveVoucherStatus} from '../lib/shared/vouchers.cjs';

const require=createRequire(import.meta.url);
const PostgresStore=require('../../postgres-store.js');

async function temporary(t:any){
  const dir=await mkdtemp(path.join(os.tmpdir(),'orchid-voucher-'));
  process.env.SHOP_DB_DIR=dir;
  process.env.ADMIN_INITIAL_PASSWORD='1111';
  t.after(async()=>{await closeDatabase();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('orchid-voucher-'))await rm(dir,{recursive:true,force:true});});
}

test('Hệ thống voucher: nạp 5 loại mặc định, đăng ký QR 3 nhóm, đề xuất theo tiền, admin duyệt cấp mã riêng và sale tra cứu chỉ đọc',async t=>{
  await temporary(t);

  // 1. 5 default voucher types from Van Orchids PDF are seeded
  const pub=await shop.publicVoucherEvent('vc_doanh_nghiep');
  assert.equal(pub.voucherTypes.length,5);
  assert.equal(pub.highlightedTypeId,'vc_doanh_nghiep');
  const ids=pub.voucherTypes.map(v=>v.id);
  for(const expected of ['vc_khoi_dong','vc_khach_le','vc_ctv_dai_ly','vc_vip','vc_doanh_nghiep'])assert.ok(ids.includes(expected));

  // 2. Customer registrations across all 3 customer groups + idempotency
  const regCorp=await shop.createVoucherRegistration({
    idempotencyKey:'idem-corp-1',
    customerGroup:'organization',
    name:'Nguyễn Minh Anh',
    phone:'0912 345 678',
    organization:'Công ty ABC',
    email:'anh@abc.vn',
    desiredAmount:25000000,
    budgetLabel:'10 – 100 triệu',
    note:'Đặt 15 chậu quà tặng đối tác',
    sourceChannel:'thiep-in',
    sourceVoucherTypeId:'vc_doanh_nghiep'
  });
  assert.match(regCorp.code,/^DK-\d{8}-[A-F0-9]{5}$/);
  // Idempotent retry returns exact same registration
  const regCorpRetry=await shop.createVoucherRegistration({
    idempotencyKey:'idem-corp-1',
    customerGroup:'organization',
    name:'Nguyễn Minh Anh',
    phone:'0912 345 678',
    organization:'Công ty ABC',
    email:'anh@abc.vn',
    desiredAmount:25000000,
    budgetLabel:'10 – 100 triệu',
    note:'Đặt 15 chậu quà tặng đối tác',
    sourceChannel:'thiep-in',
    sourceVoucherTypeId:'vc_doanh_nghiep'
  });
  assert.equal(regCorpRetry.id,regCorp.id);
  // Different payload with same idempotency key fails 409
  await assert.rejects(()=>shop.createVoucherRegistration({
    idempotencyKey:'idem-corp-1',
    customerGroup:'individual',
    name:'Khác',
    phone:'0900000001',
    desiredAmount:1500000
  }),/nội dung khác/);

  const regPartner=await shop.createVoucherRegistration({
    idempotencyKey:'idem-partner-1',
    customerGroup:'partner',
    name:'Trần Quốc Bảo',
    phone:'0988777666',
    organization:'Tiệm Hoa Bảo Vy',
    desiredAmount:6000000,
    budgetLabel:'5 – 15 triệu',
    sourceChannel:'zalo'
  });
  const regIndividual=await shop.createVoucherRegistration({
    idempotencyKey:'idem-ind-1',
    customerGroup:'individual',
    name:'Lê Thu Hà',
    phone:'0901234567',
    desiredAmount:2200000,
    sourceChannel:'facebook'
  });

  // 3. Auto-recommendation by budget & group
  const ov1=await shop.adminVoucherOverview({regStatus:'pending'});
  assert.equal(ov1.counts.pendingRegistrations,3);
  const foundCorp=ov1.registrations.find(r=>r.id===regCorp.id)!;
  const foundPartner=ov1.registrations.find(r=>r.id===regPartner.id)!;
  const foundInd=ov1.registrations.find(r=>r.id===regIndividual.id)!;
  assert.equal(foundCorp.suggestedTypeId,'vc_doanh_nghiep');
  assert.equal(foundPartner.suggestedTypeId,'vc_ctv_dai_ly');
  assert.equal(foundInd.suggestedTypeId,'vc_khach_le');

  // Admin overview in shop-catalog also reports pendingVouchers = 3
  const adminCat=await shop.adminCatalog();
  assert.equal(adminCat.overview.pendingVouchers,3);

  // 4. Admin creates a custom voucher type & can override recommendation when approving
  const customType=await shop.saveVoucherType({
    id:'vc_tet_special',
    name:'Voucher Tri ân Tết',
    codePrefix:'TET',
    customerGroups:['individual','organization'],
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

  // Admin approves Corp with recommended type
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

  // Cannot approve same registration twice
  await assert.rejects(()=>shop.issueVoucher({registrationId:regCorp.id,voucherTypeId:'vc_doanh_nghiep'}),/đã được cấp mã/);

  // Admin overrides recommendation for Individual -> grants custom vc_tet_special
  const issuedInd=await shop.issueVoucher({
    registrationId:regIndividual.id,
    voucherTypeId:'vc_tet_special',
    expiresAt:'2020-01-01', // expired date!
    adminNote:'Cấp hạn cũ để kiểm tra trạng thái hết hiệu lực'
  });
  assert.match(issuedInd.code,/^VO-TET-[A-Z0-9]{6}$/);
  assert.equal(issuedInd.effectiveStatus,'expired');

  // Admin rejects Partner registration
  await shop.rejectVoucherRegistration(regPartner.id,{adminNote:'Trùng thông tin'});

  // Admin issues a direct voucher and marks it USED
  const issuedDirect=await shop.issueVoucher({
    voucherTypeId:'vc_vip',
    customerGroup:'individual',
    customerName:'Phạm Hữu Dũng',
    customerPhone:'0933 222 111',
    customCode:'VO-VIP-DUNG01',
    adminNote:'Khách quen tại cửa hàng'
  });
  assert.equal(issuedDirect.code,'VO-VIP-DUNG01');
  const usedDirect=await shop.updateIssuedVoucher(issuedDirect.id,{status:'used',usedOrderCode:'HL-20261229-999999'});
  assert.equal(usedDirect.effectiveStatus,'used');
  assert.ok(usedDirect.usedAt);
  assert.equal(usedDirect.usedOrderCode,'HL-20261229-999999');

  // Deleting a voucher type that already issued codes keeps snapshot intact
  await shop.deleteVoucherType('vc_tet_special');
  const afterDelete=await shop.adminVoucherOverview();
  assert.equal(afterDelete.types.some(x=>x.id==='vc_tet_special'),false);
  const keptInd=afterDelete.issued.find(v=>v.id===issuedInd.id)!;
  assert.equal(keptInd.voucherTypeName,'Voucher Tri ân Tết');

  // 5. Sale read-only lookup via PostgresStore (shared DB bridge used by hoalan.smee.vn)
  const db=await database();
  const store=await PostgresStore.open({db,requireImport:false});

  // Search by code (case & hyphen insensitive)
  const byCode=await store.lookupVouchers({q:issuedCorp.code.toLowerCase().replace(/-/g,'')});
  assert.equal(byCode.items.length,1);
  assert.equal(byCode.items[0].code,issuedCorp.code);
  assert.equal(byCode.items[0].effectiveStatus,'unused');
  assert.equal((byCode.items[0] as any).adminNote,undefined); // never leaks admin internal note

  // Search by Vietnamese name without accents
  const byName=await store.lookupVouchers({q:'nguyen minh anh'});
  assert.equal(byName.items.length,1);
  assert.equal(byName.items[0].customerName,'Nguyễn Minh Anh');

  // Search by phone digits regardless of spaces
  const byPhone=await store.lookupVouchers({q:'0933222111'});
  assert.equal(byPhone.items.length,1);
  assert.equal(byPhone.items[0].code,'VO-VIP-DUNG01');
  assert.equal(byPhone.items[0].effectiveStatus,'used');

  // Filter by status counts: 1 unused, 1 used, 1 expired
  const allLookup=await store.lookupVouchers({status:'all'});
  assert.deepEqual(allLookup.counts,{all:3,unused:1,used:1,expired:1});
  assert.equal((await store.lookupVouchers({status:'expired'})).items[0].code,issuedInd.code);
  assert.equal(effectiveVoucherStatus({status:'revoked',expiresAt:null}),'expired');

  // Suggestion unit check
  const sug=suggestVoucherTypes(pub.voucherTypes,{desiredAmount:8000000,customerGroup:'individual'});
  assert.equal(sug.recommended?.type.id,'vc_vip');
});
