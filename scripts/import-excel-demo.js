'use strict';
// Nạp dữ liệu trích xuất từ "Bảng giá hoa lan.xlsx" vào PostgreSQL chung (an toàn, idempotent, không xóa đơn cũ).
const {productionConfig}=require('./production-config');
const {productMissing}=require('../hoa-lan-shop/lib/shared/catalog-readiness.cjs');

const EXCEL_WHOLESALE={
 enabled:true,
 preorderBasePrice:125000,
 yellowSurcharge:5000,
 walkinMinPrice:190000,
 walkinMaxPrice:200000,
 minPreorderDays:null,
 minPreorderQty:null,
 depositPercent:null,
 note:'Giá sỉ cành trần, chưa gồm chậu, trang trí và phí vận chuyển. Điều kiện đặt trước trao đổi khi xác nhận đơn.'
};

const EXCEL_QUICK_ESTIMATE={
 enabled:true,
 flowerMinPrice:280000,
 flowerMaxPrice:350000,
 potTiers:{
  small:{min:200000,max:500000},
  medium:{min:500000,max:1500000},
  large:{min:1500000,max:3000000},
  vip:{min:3000000,max:5000000}
 },
 woodMinPrice:2000000,
 woodMaxPrice:5000000,
 decorComboMinPrice:100000,
 decorComboMaxPrice:300000,
 note:'Giá ước tính theo từng khung sản phẩm, chưa gồm phí vận chuyển. Cửa hàng chốt theo cây và chậu thực tế.'
};

const EXCEL_PRODUCTS=[
 {
  id:'xl_lan_len_chau',f:'lan',name:'Hoa lan lên chậu',unit:'cành',
  price:null,pricingMode:'range',salePrice:null,salePriceMin:280000,salePriceMax:350000,
  includesLabor:true,packageLabor:false,branchesPerUnit:1,quantityStep:1,
  img:'',color:'',flowerColors:[],size:'',
  description:'Hoa lan hồ điệp cắm chậu hoàn chỉnh, đơn giá tính theo cành (từ 280.000 đến 350.000 đ/cành tùy loại hoa và thời điểm).',
  selectionGuide:'Đơn giá đã bao gồm công cắm lên chậu. Chọn số cành mong muốn; màu hoa cụ thể cửa hàng trao đổi theo lô thực tế.',
  active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Giá lên chậu'
 },
 {
  id:'xl_chau_nho',f:'chau',name:'Chậu nhỏ',unit:'cái',potTier:'small',
  price:null,pricingMode:'range',salePrice:null,salePriceMin:200000,salePriceMax:500000,
  quantityStep:1,img:'',color:'',size:'Cỡ nhỏ',
  description:'Giá cụ thể theo từng mẫu. Giá chậu chưa gồm hoa, decor và phí vận chuyển.',
  selectionGuide:'Phù hợp chậu từ 3 đến 7 cành, để bàn làm việc hoặc kệ nhỏ.',
  active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Chậu'
 },
 {
  id:'xl_chau_vua',f:'chau',name:'Chậu vừa',unit:'cái',potTier:'medium',
  price:null,pricingMode:'range',salePrice:null,salePriceMin:500000,salePriceMax:1500000,
  quantityStep:1,img:'',color:'',size:'Cỡ vừa',
  description:'Giá cụ thể theo từng mẫu. Giá chậu chưa gồm hoa, decor và phí vận chuyển.',
  selectionGuide:'Phù hợp chậu từ 5 đến 15 cành, đặt phòng khách, quà tặng khai trương.',
  active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Chậu'
 },
 {
  id:'xl_chau_lon',f:'chau',name:'Chậu lớn',unit:'cái',potTier:'large',
  price:null,pricingMode:'range',salePrice:null,salePriceMin:1500000,salePriceMax:3000000,
  quantityStep:1,img:'',color:'',size:'Cỡ lớn',
  description:'Giá cụ thể theo từng mẫu. Giá chậu chưa gồm hoa, decor và phí vận chuyển.',
  selectionGuide:'Phù hợp chậu từ 10 đến 30 cành, đặt sảnh, văn phòng, tặng đối tác.',
  active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Chậu'
 },
 {
  id:'xl_chau_vip',f:'chau',name:'Chậu VIP',unit:'cái',potTier:'vip',
  price:null,pricingMode:'range',salePrice:null,salePriceMin:3000000,salePriceMax:5000000,
  quantityStep:1,img:'',color:'',size:'Cỡ VIP',
  description:'Giá cụ thể theo từng mẫu. Giá chậu chưa gồm hoa, decor và phí vận chuyển.',
  selectionGuide:'Phù hợp chậu trưng bày lớn, sảnh khách sạn, sự kiện cao cấp.',
  active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Chậu'
 },
 {
  id:'xl_lua',f:'go',name:'Lũa',unit:'khúc',
  price:null,pricingMode:'range',salePrice:null,salePriceMin:2000000,salePriceMax:5000000,
  quantityStep:1,img:'',color:'',size:'',
  description:'Linh hoạt, báo giá theo từng khúc thực tế. Giá lũa chưa gồm hoa, chậu, decor và phí vận chuyển.',
  selectionGuide:'Mỗi khúc lũa có dáng và kích thước riêng; cửa hàng gửi ảnh khúc thực tế để duyệt trước khi ghép.',
  active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Lũa'
 },
 {
  id:'xl_decor_combo',f:'decor',decorKind:'combo',name:'Combo trang trí',unit:'bộ',
  price:null,pricingMode:'range',salePrice:null,salePriceMin:100000,salePriceMax:300000,
  quantityStep:1,img:'',color:'',size:'',
  description:'Combo phụ kiện trang trí hoàn thiện chậu lan (rêu, sỏi, nơ, thiệp theo tổng thể chậu).',
  selectionGuide:'Chọn nhanh khi muốn hoàn thiện trang trí đồng bộ cho cả chậu.',
  active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Decor'
 },
 {
  id:'xl_decor_reu',f:'decor',decorKind:'accessory',name:'Rêu, dớn phủ mặt',unit:'gói',
  price:null,pricingMode:'quote',salePrice:null,salePriceMin:null,salePriceMax:null,
  quantityStep:1,img:'',color:'',size:'',
  description:'Phụ kiện trang trí chậu — cửa hàng tư vấn và báo giá theo cỡ chậu.',
  selectionGuide:'',active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Decor'
 },
 {
  id:'xl_decor_soi',f:'decor',decorKind:'accessory',name:'Sỏi trang trí',unit:'gói',
  price:null,pricingMode:'quote',salePrice:null,salePriceMin:null,salePriceMax:null,
  quantityStep:1,img:'',color:'',size:'',
  description:'Phụ kiện trang trí chậu — cửa hàng tư vấn và báo giá theo cỡ chậu.',
  selectionGuide:'',active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Decor'
 },
 {
  id:'xl_decor_cay_phu',f:'decor',decorKind:'foliage',name:'Cây phụ, cây lá',unit:'cây',
  price:null,pricingMode:'quote',salePrice:null,salePriceMin:null,salePriceMax:null,
  quantityStep:1,img:'',color:'',size:'',
  description:'Cây phụ, cây lá xanh phối cùng lan — báo giá theo loại thực tế.',
  selectionGuide:'',active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Decor'
 },
 {
  id:'xl_decor_no',f:'decor',decorKind:'accessory',name:'Nơ, ruy băng',unit:'cái',
  price:null,pricingMode:'quote',salePrice:null,salePriceMin:null,salePriceMax:null,
  quantityStep:1,img:'',color:'',size:'',
  description:'Phụ kiện trang trí chậu — nơ, ruy băng theo màu hoa và dịp tặng.',
  selectionGuide:'',active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Decor'
 },
 {
  id:'xl_decor_thiep',f:'decor',decorKind:'accessory',name:'Thiệp, bảng tên',unit:'cái',
  price:null,pricingMode:'quote',salePrice:null,salePriceMin:null,salePriceMax:null,
  quantityStep:1,img:'',color:'',size:'',
  description:'Thiệp chúc mừng, bảng tên in lời chúc theo yêu cầu.',
  selectionGuide:'',active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Decor'
 },
 {
  id:'xl_decor_led',f:'decor',decorKind:'accessory',name:'Đèn LED',unit:'bộ',
  price:null,pricingMode:'quote',salePrice:null,salePriceMin:null,salePriceMax:null,
  quantityStep:1,img:'',color:'',size:'',
  description:'Đèn LED trang trí chậu lan hoặc tiểu cảnh.',
  selectionGuide:'',active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Decor'
 },
 {
  id:'xl_space_le_tan',f:'decor',decorKind:'space',name:'Decor quầy lễ tân, bàn tiếp khách',unit:'gói',
  price:null,pricingMode:'quote',salePrice:null,salePriceMin:null,salePriceMax:null,
  quantityStep:1,img:'',color:'',size:'',
  description:'Dịch vụ decor không gian quầy lễ tân, bàn tiếp khách — khảo sát và báo giá theo thực tế.',
  selectionGuide:'Gửi ảnh vị trí đặt và kích thước dự kiến để cửa hàng lên phương án.',
  active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Decor'
 },
 {
  id:'xl_space_sanh',f:'decor',decorKind:'space',name:'Decor sảnh công ty, khách sạn',unit:'gói',
  price:null,pricingMode:'quote',salePrice:null,salePriceMin:null,salePriceMax:null,
  quantityStep:1,img:'',color:'',size:'',
  description:'Dịch vụ decor sảnh công ty, khách sạn — thiết kế và báo giá theo diện tích thực tế.',
  selectionGuide:'Gửi ảnh sảnh, ngân sách dự kiến và thời gian cần thi công.',
  active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Decor'
 },
 {
  id:'xl_space_su_kien',f:'decor',decorKind:'space',name:'Decor sân khấu, sự kiện',unit:'gói',
  price:null,pricingMode:'quote',salePrice:null,salePriceMin:null,salePriceMax:null,
  quantityStep:1,img:'',color:'',size:'',
  description:'Dịch vụ decor hoa lan sân khấu, hội nghị, sự kiện — báo giá theo hạng mục thực tế.',
  selectionGuide:'Gửi lịch sự kiện, hình không gian và tông màu chủ đạo.',
  active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Decor'
 },
 {
  id:'xl_space_tet',f:'decor',decorKind:'space',name:'Decor tiểu cảnh Tết',unit:'gói',
  price:null,pricingMode:'quote',salePrice:null,salePriceMin:null,salePriceMax:null,
  quantityStep:1,img:'',color:'',size:'',
  description:'Thiết kế và thi công tiểu cảnh lan hồ điệp trưng bày dịp Tết.',
  selectionGuide:'Gửi diện tích trưng bày, ngân sách dự kiến và ngày cần hoàn thiện.',
  active:true,priceConfirmed:true,sourceLabel:'Bảng giá hoa lan.xlsx · Decor'
 }
];

async function importExcelDemo(db,{overwrite=false,hideOldSeed=false,dryRun=false}={}){
 for(const p of EXCEL_PRODUCTS){
  const missing=productMissing(p);
  if(missing.length)throw new Error('Dữ liệu mẫu không hợp lệ ('+p.id+'): '+missing.join(', '));
 }
 return db.transaction(async c=>{
  await c.query('SELECT id FROM settings WHERE id=1 FOR UPDATE');
  const settingRow=(await c.query('SELECT data FROM settings WHERE id=1')).rows[0];
  if(!settingRow)throw new Error('Chưa có bảng settings trong database. Hãy khởi động app/chạy migration trước.');
  const currentSettings=settingRow.data;
  const existingRows=(await c.query('SELECT id,data FROM products')).rows;
  const byId=new Map(existingRows.map(r=>[r.id,r.data]));
  const inserted=[],updated=[],skipped=[],hiddenOld=[];

  for(const item of EXCEL_PRODUCTS){
   const prev=byId.get(item.id);
   if(!prev){
    if(!dryRun)await c.query('INSERT INTO products(id,data) VALUES($1,$2::jsonb)',[item.id,JSON.stringify(item)]);
    inserted.push(item.id);
   }else if(overwrite){
    // Giữ lại ảnh thật admin đã tải lên nếu có.
    const merged={...item,img:prev.img||item.img};
    delete merged.deletedAt;
    if(!dryRun)await c.query('UPDATE products SET data=$2::jsonb WHERE id=$1',[item.id,JSON.stringify(merged)]);
    updated.push(item.id);
   }else{
    skipped.push(item.id);
   }
  }

  if(hideOldSeed){
   const xlIds=new Set(EXCEL_PRODUCTS.map(p=>p.id));
   for(const [id,data] of byId.entries()){
    if(!xlIds.has(id)&&!data.deletedAt&&data.f!=='tt'&&data.active!==false){
     if(!dryRun)await c.query('UPDATE products SET data=$2::jsonb WHERE id=$1',[id,JSON.stringify({...data,active:false})]);
     hiddenOld.push(id);
    }
   }
  }

  const prevWholesale=currentSettings.wholesale||{};
  const nextWholesale={
   ...EXCEL_WHOLESALE,
   ...(prevWholesale.minPreorderDays!=null?{minPreorderDays:prevWholesale.minPreorderDays}:{}),
   ...(prevWholesale.minPreorderQty!=null?{minPreorderQty:prevWholesale.minPreorderQty}:{}),
   ...(prevWholesale.depositPercent!=null?{depositPercent:prevWholesale.depositPercent}:{})
  };
  const nextSettings={
   ...currentSettings,
   wholesale:nextWholesale,
   quickEstimate:EXCEL_QUICK_ESTIMATE,
   revision:Number(currentSettings.revision||1)+1,
   sharedUpdatedAt:Date.now()
  };

  if(!dryRun){
   await c.query('UPDATE settings SET data=$1::jsonb WHERE id=1',[JSON.stringify(nextSettings)]);
   await c.query(
    'INSERT INTO admin_audit(entity_type,entity_id,entity_name,operation,action,actor,changes) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)',
    ['settings','1','Bảng giá hoa lan.xlsx','update','Nạp dữ liệu từ Bảng giá hoa lan.xlsx','Script nạp dữ liệu',JSON.stringify([
     {field:'excelImport.inserted',before:0,after:inserted.length},
     {field:'excelImport.updated',before:0,after:updated.length},
     {field:'excelImport.skipped',before:0,after:skipped.length},
     {field:'excelImport.hiddenOld',before:0,after:hiddenOld.length}
    ])]
   );
  }

  return {dryRun,inserted:inserted.length,updated:updated.length,skipped:skipped.length,hiddenOld:hiddenOld.length,revision:nextSettings.revision,ids:{inserted,updated,skipped,hiddenOld}};
 });
}

async function main(){
 const args=new Set(process.argv.slice(2));
 const overwrite=args.has('--overwrite');
 const hideOldSeed=args.has('--hide-old-seed');
 const dryRun=args.has('--dry-run');
 const connectionString=process.env.DATABASE_URL||productionConfig().common.DATABASE_URL;
 const {Pool}=require('pg');
 const pool=new Pool({connectionString,max:2});
 const db={
  query:(sql,values)=>pool.query(sql,values),
  transaction:async fn=>{
   const c=await pool.connect();
   try{await c.query('BEGIN');const res=await fn(c);await c.query('COMMIT');return res;}
   catch(e){await c.query('ROLLBACK');throw e;}
   finally{c.release();}
  }
 };
 try{
  const result=await importExcelDemo(db,{overwrite,hideOldSeed,dryRun});
  console.log(JSON.stringify(result,null,2));
 }finally{
  await pool.end();
 }
}

if(require.main===module){
 main().catch(err=>{console.error('Lỗi nạp dữ liệu:',err.message);process.exitCode=1;});
}
module.exports={importExcelDemo,EXCEL_PRODUCTS,EXCEL_WHOLESALE,EXCEL_QUICK_ESTIMATE};
