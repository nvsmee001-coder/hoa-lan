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

test('Trang /event/voucher ẩn bảng hạng voucher, cho admin soạn cấp độ chậu lan, đăng ký không phân nhóm và đề xuất theo số tiền',async t=>{
  await temporary(t);

  // 1. Public event page never leaks internal voucherTypes/discount brackets; returns 4 default orchid showcase tiers
  const pub=await shop.publicVoucherEvent('vc_doanh_nghiep');
  assert.equal((pub as any).voucherTypes,undefined);
  assert.equal(pub.hasInviteCard,true);
  assert.equal(pub.sourceVoucherTypeId,'vc_doanh_nghiep');
  assert.equal(pub.eventConfig.brandName,'Van Orchids');
  assert.equal(pub.eventConfig.tiers.length,4);

  // Admin edits event page content, shared shopLogo & orchid showcase tiers
  const updatedConfig=await shop.saveVoucherEventConfig({
    brandName:'Van Orchids Atelier',
    shopLogo:'/images/white.webp',
    eyebrow:'Lời mời đặc quyền',
    headline:'Chọn dáng lan mong muốn',
    subtitle:'Chuyên viên sẽ gửi mã ưu đãi riêng qua Zalo.',
    heroImage:'/images/white.webp',
    tiers:[
      {id:'t_1',title:'Chậu bàn trà 5 cành',priceLabel:'1,5 – 2,5 triệu',amount:2000000,orchidSummary:'Hồ điệp trắng 5 cành chậu gốm',img:'/images/voucher/tier-compact.jpg',active:true},
      {id:'t_2',title:'Chậu sảnh VIP 18 cành',priceLabel:'8 – 15 triệu',amount:10000000,orchidSummary:'Hồ điệp ghép lũa cao cấp',img:'/images/voucher/tier-vip.jpg',active:true},
      {id:'t_hidden',title:'Ẩn tạm',priceLabel:'20 triệu',amount:20000000,orchidSummary:'',img:'',active:false}
    ]
  });
  assert.equal(updatedConfig.tiers.length,3);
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
    desiredAmount:2200000,
    sourceChannel:'facebook'
  });

  // 3. Auto-recommendation purely by desiredAmount (and QR source tie-breaker)
  const ov1=await shop.adminVoucherOverview({regStatus:'pending'});
  assert.equal(ov1.types.length,5);
  assert.equal(ov1.counts.pendingRegistrations,3);
  const foundCorp=ov1.registrations.find(r=>r.id===regCorp.id)!;
  const foundMid=ov1.registrations.find(r=>r.id===regMid.id)!;
  const foundSmall=ov1.registrations.find(r=>r.id===regSmall.id)!;
  assert.equal(foundCorp.suggestedTypeId,'vc_doanh_nghiep');
  assert.equal(foundMid.suggestedTypeId,'vc_vip');
  assert.equal(foundSmall.suggestedTypeId,'vc_khach_le');

  const adminCat=await shop.adminCatalog();
  assert.equal(adminCat.overview.pendingVouchers,3);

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
    customCode:'VO-VIP-DUNG01',
    adminNote:'Khách quen tại cửa hàng'
  });
  const usedDirect=await shop.updateIssuedVoucher(issuedDirect.id,{status:'used',usedOrderCode:'HL-20261229-999999'});
  assert.equal(usedDirect.effectiveStatus,'used');
  assert.ok(usedDirect.usedAt);

  // Deleting a voucher type preserves issued snapshots
  await shop.deleteVoucherType('vc_tet_special');
  const afterDelete=await shop.adminVoucherOverview();
  assert.equal(afterDelete.types.some(x=>x.id==='vc_tet_special'),false);
  assert.equal(afterDelete.issued.find(v=>v.id===issuedSmall.id)!.voucherTypeName,'Voucher Tri ân Tết');

  // 5. Sale read-only lookup via PostgresStore
  const db=await database();
  const store=await PostgresStore.open({db,requireImport:false});

  const byCode=await store.lookupVouchers({q:issuedCorp.code.toLowerCase().replace(/-/g,'')});
  assert.equal(byCode.items.length,1);
  assert.equal(byCode.items[0].effectiveStatus,'unused');
  assert.equal((byCode.items[0] as any).adminNote,undefined);

  const byName=await store.lookupVouchers({q:'nguyen minh anh'});
  assert.equal(byName.items.length,1);

  const byPhone=await store.lookupVouchers({q:'0933222111'});
  assert.equal(byPhone.items.length,1);
  assert.equal(byPhone.items[0].effectiveStatus,'used');

  const allLookup=await store.lookupVouchers({status:'all'});
  assert.deepEqual(allLookup.counts,{all:3,unused:1,used:1,expired:1});
  assert.equal(effectiveVoucherStatus({status:'revoked',expiresAt:null}),'expired');

  const sug=suggestVoucherTypes(ov1.types,{desiredAmount:8000000});
  assert.equal(sug.recommended?.type.id,'vc_vip');
});
