'use strict';
// Kho nội dung riêng. Chỉ mở khi truy cập Cẩm nang/Mẫu chậu, không chạm bảng giá.
const fs=require('node:fs/promises');
const path=require('node:path');
const Pricing=require('./pricing');
const categories=['nhan-biet','cham-soc','ky-thuat','phoi-mau','tu-van','phong-thuy'];
const fail=message=>{throw Object.assign(new Error(message),{status:400});};
function text(value,label,max,required=false){
  if(typeof value!=='string'||value.length>max)fail(label+' không hợp lệ hoặc quá dài.');
  const result=value.trim();if(required&&!result)fail('Cần nhập '+label.toLowerCase()+'.');return result;
}
function webUrl(value){
  value=text(value,'Đường dẫn',2000);if(!value)return '';
  let url;try{url=new URL(value);}catch{fail('Đường dẫn cần bắt đầu bằng https:// hoặc http://.');}
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password)fail('Đường dẫn không hợp lệ.');return url.href;
}
function validate(kind,input,catalog){
  if(!input||!Array.isArray(input.items)||input.items.length>500)fail('Danh sách nội dung không hợp lệ.');
  const ids=new Set();
  return input.items.map(item=>{
    if(!item||typeof item.id!=='string'||!/^[\w-]{1,80}$/.test(item.id)||ids.has(item.id))fail('Mã nội dung bị trùng hoặc không hợp lệ.');ids.add(item.id);
    if(!['draft','published'].includes(item.status))fail('Trạng thái nội dung không hợp lệ.');
    const base={id:item.id,status:item.status,img:Pricing.imageUrl(item.img||''),updatedAt:Number.isSafeInteger(item.updatedAt)&&item.updatedAt>=0?item.updatedAt:0};
    if(kind==='guides'){
      if(!categories.includes(item.category))fail('Nhóm hướng dẫn không hợp lệ.');
      if(!Array.isArray(item.sources)||item.sources.length>8)fail('Mỗi bài dùng tối đa 8 nguồn tham khảo.');
      return {...base,title:text(item.title,'Tiêu đề',150,true),category:item.category,summary:text(item.summary,'Tóm tắt',400),body:text(item.body,'Nội dung',12000,true),sources:item.sources.map(webUrl).filter(Boolean)};
    }
    if(!Array.isArray(item.lines)||!item.lines.length||item.lines.length>60)fail('Mẫu chậu cần từ 1 đến 60 thành phần.');
    if(!['canh','goi'].includes(item.laborMode))fail('Cách tính công không hợp lệ.');
    const seen=new Set(),products=catalog&&new Map(catalog.products.map(p=>[p.id,p]));
    const lines=item.lines.map(l=>{
      if(!l||typeof l.productId!=='string'||!/^[\w-]{1,80}$/.test(l.productId)||seen.has(l.productId))fail('Thành phần bị trùng hoặc thiếu sản phẩm.');seen.add(l.productId);
      if(typeof l.qty!=='number'||!Number.isFinite(l.qty)||l.qty<=0||l.qty>10000||Math.abs(l.qty*1e6-Math.round(l.qty*1e6))>1e-6)fail('Số lượng phải lớn hơn 0, tối đa 10.000 và có tối đa sáu chữ số thập phân.');
      const p=products?.get(l.productId);
      if(p&&!Pricing.selling.validQuantity(p,l.qty))fail('Số lượng cần đúng bước và đơn vị bán của sản phẩm.');
      if(products&&item.status==='published'&&(!p||!p.active))fail('Mẫu đang hiện chứa sản phẩm đã xóa hoặc ẩn. Hãy thay thành phần hoặc lưu nháp.');
      return {productId:l.productId,qty:l.qty,required:l.required!==false};
    });
    if(products&&item.status==='published')for(const group of ['lan','chau'])if(!lines.some(l=>l.required&&products.get(l.productId)?.f===group))fail('Mẫu đang hiện cần có hoa và chậu là thành phần bắt buộc.');
    return {...base,name:text(item.name,'Tên mẫu',150,true),occasion:text(item.occasion,'Dịp sử dụng',100),colors:text(item.colors,'Màu sắc',100),description:text(item.description,'Mô tả',2000),steps:text(item.steps,'Các bước thực hiện',6000),notes:text(item.notes,'Lưu ý',2000),verified:item.verified===true,laborMode:item.laborMode,lines};
  });
}
async function open(kind,dataDir,storage){
  if(!['guides','templates'].includes(kind))throw new Error('Unknown content kind');
  if(storage?.centralAdmin&&kind==='templates')return {async get(admin=false){const value=await storage.read('templates.json');return {...value,items:admin?value.items:value.items.filter(t=>t.status==='published')};},async update(){throw Object.assign(new Error('Sửa mẫu tại admin chung dathoa.'),{status:410});}};
  const file=path.join(dataDir,kind+'.json');
  let value;
  try{value=storage?await storage.read(kind+'.json'):JSON.parse(await fs.readFile(file,'utf8'));}catch(e){
    if(e.code!=='ENOENT')throw e;
    value=JSON.parse(await fs.readFile(path.join(__dirname,kind+'.seed.json'),'utf8'));
    await atomic(value);
  }
  if(!Number.isSafeInteger(value.revision)||value.revision<1)throw new Error('Phiên bản nội dung không hợp lệ.');
  value={...value,items:validate(kind,value)};
  async function atomic(next){if(storage)return storage.write(kind+'.json',next);const temp=file+'.tmp';await fs.writeFile(temp,JSON.stringify(next,null,2)+'\n',{mode:0o600});await fs.rename(temp,file);}
  return {
    async get(admin=false){if(storage){const fresh=await storage.read(kind+'.json');value={...fresh,items:validate(kind,fresh)};}return {...value,items:admin?value.items:value.items.filter(x=>x.status==='published')};},
    async update(input,catalog){
      if(storage){const fresh=await storage.read(kind+'.json');value={...fresh,items:validate(kind,fresh)};}
      if(input.revision!==value.revision)throw Object.assign(new Error('Nội dung đã được sửa ở cửa sổ khác. Tải lại danh sách trước khi lưu tiếp.'),{status:409});
      const now=Date.now(),items=validate(kind,input,catalog);
      const old=new Map(value.items.map(i=>[i.id,i]));
      for(const item of items){const previous=old.get(item.id);item.updatedAt=previous&&JSON.stringify({...previous,updatedAt:0})===JSON.stringify({...item,updatedAt:0})?previous.updatedAt:now;}
      const next={revision:value.revision+1,updatedAt:now,items};await atomic(next);value=next;return next;
    }
  };
}
module.exports={open,validate};
