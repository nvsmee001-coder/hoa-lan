/* ExcelJS chỉ được tải khi người dùng xuất Excel. */
window.exportLanQuotes = async function(list, fname, toast) {
 const calc=LanPricing.calculate, norm=x=>x;
 const F=[{k:'lan',n:'Hoa lan'},{k:'cong',n:'Công cắm'},{k:'chau',n:'Chậu'},{k:'tt',n:'Trang trí'},{k:'go',n:'Gỗ lũa'},{k:'decor',n:'Cây lá phụ / decor'},{k:'base',n:'Đế chậu'}];
 const pad=n=>String(n).padStart(2,'0');
 const fmtD=t=>{const d=new Date(t);return pad(d.getDate())+'/'+pad(d.getMonth()+1)+'/'+d.getFullYear()+' '+pad(d.getHours())+':'+pad(d.getMinutes())};
 async function loadXL(){if(window.ExcelJS)return;await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='exceljs.min.js';s.onload=resolve;s.onerror=()=>{s.remove();reject(new Error('load'))};document.head.appendChild(s)});if(!window.ExcelJS)throw new Error('load')}
 async function saveFile(name,blob){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
const GRN='FF1F4D3A',fill=a=>({type:'pattern',pattern:'solid',fgColor:{argb:a}}),YEL=fill('FFFFF3C4'),thin={style:'thin',color:{argb:'FFCCD3CC'}};
function writeConfiguredQuote(ws,q){
 const computed=calc(q),c={...computed,...q};ws.columns=[8,36,14,14,22,22,24,16].map(width=>({width}));
 ws.mergeCells('A1:H1');ws.getCell('A1').value='BÁO GIÁ CHẬU HOA LAN';ws.getCell('A1').font={bold:true,size:16,color:{argb:GRN}};
 ws.mergeCells('A2:H2');ws.getCell('A2').value=(q.code||'')+' · '+(q.customer||'Khách lẻ')+' · '+(q.name||'');
 ws.mergeCells('A3:H3');ws.getCell('A3').value='Giá tại thời điểm lập. Mỗi quy cách có giá riêng; muốn sửa thành phần hoặc số lượng, tính lại trên web rồi xuất lại.';ws.getCell('A3').alignment={wrapText:true};ws.getRow(3).height=36;
 ws.getRow(5).values=['STT','Thành phần','Đơn vị','Số lượng','Giá bán / đơn vị','Tiền thành phần','Cách tính',''];ws.getRow(5).font={bold:true};let row=6,index=1;
 const fmtR=(a,b)=>a==null&&b==null?'Liên hệ báo giá':a===b||b==null?Math.round(a):Math.round(a).toLocaleString('vi-VN')+' – '+Math.round(b).toLocaleString('vi-VN')+' đ';
 for(const f of F.filter(f=>f.k!=='cong'))for(const line of q.lines[f.k]||[]){
  const mode=line.pricingMode||'cost';
  if(line.includedInPot){ws.getRow(row++).values=[index++,line.name,line.unit,line.qty,0,0,'Đã gộp trong chậu',''];continue;}
  if(mode==='quote'){ws.getRow(row++).values=[index++,line.name,line.unit,line.qty,'Liên hệ báo giá','Báo giá riêng','Liên hệ báo giá',''];continue;}
  if(mode==='range'){ws.getRow(row++).values=[index++,line.name,line.unit,line.qty,fmtR(line.salePriceMin,line.salePriceMax),fmtR(line.salePriceMin*line.qty,line.salePriceMax*line.qty),'Khung giá bán',''];continue;}
  const fixed=mode==='fixed',price=fixed?line.salePrice:Math.round(line.price*(1+q.markup/100));
  ws.getRow(row++).values=[index++,line.name,line.unit,line.qty,price,Math.round(fixed?price*line.qty:line.price*line.qty*(1+q.markup/100)),fixed?'Giá bán cố định':'Giá vốn cộng tỷ lệ',''];
 }
 ws.getRow(row++).values=['','Công hoàn thiện',c.laborMode==='goi'?'gói':'cành',c.laborQuantity??c.congQty,Math.round((c.laborUnitPrice??q.cong.price)*(1+q.markup/100)),Math.round(c.sub.cong*(1+q.markup/100)),c.allFlowersIncludeLabor?'Đã gồm trong giá hoa':'Đã cộng tỷ lệ',''];
 const cost=row++;ws.getRow(cost).values=['','Giá vốn',null,null,null,c.costKnown===false?'Chưa đủ giá vốn':c.cost];
 const sell=row++;ws.getRow(sell).values=['','GIÁ BÁN HOÀN THIỆN',null,null,null,c.sell,c.isRange?'Đến '+Math.round(c.sellMax).toLocaleString('vi-VN')+' đ'+(c.hasQuoteOnly?' + báo giá riêng':''):(c.hasQuoteOnly?'+ báo giá riêng':'')];ws.getRow(sell).font={bold:true,size:13};
 if(q.voucher){
  const v=q.voucher;
  ws.getRow(row++).values=['','Voucher áp dụng: '+v.code+' (Khách: '+(v.customerName||'')+')',null,null,null,v.isGiftOnly?0:-Math.round(v.discountMin||0),v.isGiftOnly?(v.comboBenefit||v.benefitSummary):(v.discountMin!==v.discountMax?'Giảm đến '+Math.round(v.discountMax).toLocaleString('vi-VN')+' đ':(v.benefitSummary||''))];
  if(!v.isGiftOnly){
   const afterR=row++;ws.getRow(afterR).values=['','THÀNH TIỀN SAU VOUCHER',null,null,null,Math.round(v.finalSellMin??c.sell),v.finalSellMin!==v.finalSellMax?'Đến '+Math.round(v.finalSellMax).toLocaleString('vi-VN')+' đ':''];ws.getRow(afterR).font={bold:true,size:13,color:{argb:GRN}};
  }
 }
 const profit=row++;ws.getRow(profit).values=['','Lợi nhuận',null,null,null,c.costKnown===false?'Chưa đủ giá vốn':c.profit,c.costKnown!==false&&c.isRange?'Đến '+Math.round(c.profitMax).toLocaleString('vi-VN')+' đ':''];
 ws.getRow(row++).values=['','Giá tổng đã áp dụng công, quy tắc giá mẫu và bước làm tròn của cửa hàng.'];if(q.note)ws.getRow(row).values=['','Ghi chú: '+q.note];for(let r=6;r<=row;r++){ws.getCell('E'+r).numFmt='#,##0';ws.getCell('F'+r).numFmt='#,##0';ws.getCell('D'+r).numFmt='0.######';}ws.views=[{state:'frozen',ySplit:5}];
 return {cost:'F'+cost,sell:'F'+sell,profit:'F'+profit,c};
}
function writeQuote(ws,qq){
 if(qq.recipePricing||Object.values(qq.lines).some(lines=>lines.some(l=>['fixed','range','quote'].includes(l.pricingMode)||l.includesLabor||l.branchesPerUnit!=null||l.packageLabor)))return writeConfiguredQuote(ws,qq);
 const c=calc(qq),q2=norm(qq),laborUnit=(qq.lines.lan||[]).every(l=>l.unit==='cành')?'cành':'cây';
 ws.columns=[6,12,38,8,11,15,17,10].map(w=>({width:w}));
 ws.mergeCells('A1:H1');const t=ws.getCell('A1');t.value='BÁO GIÁ CHẬU HOA LAN';t.font={bold:true,size:16,color:{argb:GRN}};
 const info=[['Mã báo giá',q2.code||''],['Ngày lập',fmtD(q2.ts||Date.now())],['Khách hàng',q2.customer||'Khách lẻ'],['Tên mẫu',q2.name||''],['Ghi chú',q2.note||'']];
 info.forEach(([k,v],i)=>{const r=2+i;ws.getCell(`A${r}`).value=k;ws.getCell(`A${r}`).font={color:{argb:'FF5A685F'}};ws.mergeCells(`C${r}:H${r}`);ws.getCell(`C${r}`).value=v});
 const H=8;ws.getRow(H).values=['STT','Yếu tố','Hạng mục','ĐVT','Số lượng','Đơn giá (đ)','Thành tiền (đ)','Tỷ trọng'];
 for(let i=1;i<=8;i++){const cl=ws.getRow(H).getCell(i);cl.font={bold:true,color:{argb:'FFFFFFFF'}};cl.fill=fill(GRN);cl.alignment={horizontal:'center',vertical:'middle',wrapText:true}}
 let r=H+1,lanQ='0';const subR={};const ROM=['I','II','III','IV','V','VI','VII'];
 F.forEach((f,fi)=>{
  const hr=ws.getRow(r);hr.getCell(1).value=ROM[fi];hr.getCell(2).value=f.n.toUpperCase();ws.mergeCells(r,2,r,8);for(let i=1;i<=8;i++){hr.getCell(i).fill=fill('FFEAF3EC');hr.getCell(i).font={bold:true,color:{argb:GRN}}}r++;
  const first=r;
  if(f.k==='cong'){const cg=q2.cong,row=ws.getRow(r),goi=cg.mode==='goi';
   row.getCell(1).value=1;row.getCell(2).value=f.n;row.getCell(3).value=goi?'Công cắm trọn gói':(cg.auto?'Công cắm theo số cành lan (tự lấy = tổng số cành lan)':'Công cắm theo số cành');row.getCell(4).value=goi?'gói':laborUnit;
   const e=row.getCell(5);if(goi)e.value=1;else if(cg.auto)e.value={formula:lanQ,result:c.lanQty};else{e.value=+cg.qty||0;e.fill=YEL}
   row.getCell(6).value=+cg.price||0;row.getCell(6).fill=YEL;row.getCell(7).value={formula:`E${r}*F${r}`,result:c.sub.cong};r++}
  else{const lsx=q2.lines[f.k]||[];
   if(!lsx.length){const row=ws.getRow(r);row.getCell(3).value='(không có)';row.getCell(5).value=0;row.getCell(6).value=0;row.getCell(5).fill=YEL;row.getCell(6).fill=YEL;row.getCell(7).value={formula:`E${r}*F${r}`,result:0};r++}
   lsx.forEach((l,i)=>{const row=ws.getRow(r);row.getCell(1).value=i+1;row.getCell(2).value=f.n;row.getCell(3).value=l.name||'(chưa đặt tên)';row.getCell(4).value=l.unit||'';
    row.getCell(5).value=+l.qty||0;row.getCell(5).fill=YEL;row.getCell(6).value=+l.price||0;row.getCell(6).fill=YEL;row.getCell(7).value={formula:`E${r}*F${r}`,result:(+l.qty||0)*(+l.price||0)};r++})}
  const last=r-1,sr=ws.getRow(r);sr.getCell(3).value='Cộng '+f.n.toLowerCase();
  if(f.k==='lan'){sr.getCell(5).value={formula:`SUM(E${first}:E${last})`,result:c.lanQty};lanQ=`E${r}`}
  sr.getCell(7).value={formula:`SUM(G${first}:G${last})`,result:c.sub[f.k]};sr.font={bold:true};subR[f.k]=r;r++});
 const tEnd=r-1;
 for(let rr=H;rr<=tEnd;rr++)for(let i=1;i<=8;i++)ws.getRow(rr).getCell(i).border={top:thin,left:thin,bottom:thin,right:thin};
 r++;
 const put=(label,val,fmt,opt={})=>{const row=ws.getRow(r);ws.mergeCells(r,1,r,6);row.getCell(1).value=label;row.getCell(1).alignment={horizontal:'right'};row.getCell(1).font={bold:!!opt.b};
  const g=row.getCell(7);g.value=val;g.numFmt=fmt;if(opt.fill)g.fill=opt.fill;g.font={bold:!!opt.b,size:opt.s||11,color:opt.col?{argb:opt.col}:undefined};g.border={top:thin,left:thin,bottom:thin,right:thin};return r++};
 const costR=put('TỔNG GIÁ VỐN (5 yếu tố)',{formula:F.map(f=>'G'+subR[f.k]).join('+'),result:c.cost},'#,##0',{b:1});
 F.forEach(f=>{const x=subR[f.k];ws.getCell(`H${x}`).value={formula:`IF($G$${costR}=0,0,G${x}/$G$${costR})`,result:c.cost?c.sub[f.k]/c.cost:0};ws.getCell(`H${x}`).numFmt='0.0%'});
 const pctR=put('Tỷ lệ lợi nhuận trên giá vốn',(+q2.markup||0)/100,'0.0%',{fill:YEL});
 const rawR=put('Giá bán trước làm tròn = ROUND(Giá vốn × (1 + Tỷ lệ LN), 0)',{formula:`ROUND(G${costR}*(1+G${pctR}),0)`,result:c.raw},'#,##0');
 const stR=put('Làm tròn lên bội số (0 = không làm tròn)',+q2.round||0,'#,##0',{fill:YEL});
 const sellR=put('GIÁ BÁN',{formula:`IF(G${stR}>0,CEILING(G${rawR},G${stR}),G${rawR})`,result:c.sell},'#,##0',{b:1,s:13,fill:fill('FFE8F2F4'),col:'FF276B75'});
 if(q2.voucher){
  const v=q2.voucher;
  if(v.isGiftOnly){
   put('Voucher áp dụng ('+v.code+' · '+(v.customerName||'')+')',v.comboBenefit||v.benefitSummary,'@',{b:1});
  }else{
   put('Giảm theo voucher '+v.code+' (Khách: '+(v.customerName||'')+')',-Math.round(v.discountMin||0),'#,##0',{b:1});
   put('THÀNH TIỀN SAU VOUCHER',Math.round(v.finalSellMin??c.sell),'#,##0',{b:1,s:13,fill:fill('FFEAF3EC'),col:GRN});
  }
 }
 const pfR=put('Lợi nhuận = Giá bán − Giá vốn',{formula:`G${sellR}-G${costR}`,result:c.profit},'#,##0',{b:1});
 put('Biên lợi nhuận trên giá bán',{formula:`IF(G${sellR}=0,0,G${pfR}/G${sellR})`,result:c.sell?c.profit/c.sell:0},'0.0%');
 r++;ws.mergeCells(r,1,r,8);const n=ws.getCell(`A${r}`);n.value='Ô nền vàng là ô nhập liệu: sửa số lượng, đơn giá, tỷ lệ lợi nhuận hoặc bước làm tròn thì toàn bộ thành tiền, giá vốn và giá bán tự tính lại.';n.font={italic:true,color:{argb:'FF5A685F'}};n.alignment={wrapText:true};ws.getRow(r).height=32;
 for(let rr=H+1;rr<=tEnd;rr++){ws.getCell(`F${rr}`).numFmt='#,##0';ws.getCell(`G${rr}`).numFmt='#,##0';ws.getCell(`E${rr}`).numFmt='#,##0.##'}
 ws.views=[{state:'frozen',ySplit:H}];ws.pageSetup={paperSize:9,orientation:'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0};
 return {cost:`G${costR}`,sell:`G${sellR}`,profit:`G${pfR}`,c};
}
async function exportX(list,fname){
  toast('Đang tạo file Excel…');
 try{await loadXL()}catch(e){toast('Không tải được bộ tạo Excel, thử lại sau.');return}
 try{const wb=new ExcelJS.Workbook();wb.creator='Tính giá chậu lan';wb.calcProperties.fullCalcOnLoad=true;
  const sum=list.length>1?wb.addWorksheet('Tổng hợp'):null;const used=new Set(),refs=[];
  for(const h of list){let nm=String(h.code||'Bao gia').replace(/[:\\/?*\[\]']/g,'').slice(0,28)||'Bao gia',k=nm,i=2;while(used.has(k))k=nm+'_'+i++;used.add(k);
   const ws=wb.addWorksheet(k);refs.push({k,h,...writeQuote(ws,h)})}
  if(sum){sum.columns=[6,18,18,26,30,15,15,15,12].map(w=>({width:w}));sum.mergeCells('A1:I1');sum.getCell('A1').value='TỔNG HỢP BÁO GIÁ CHẬU LAN';sum.getCell('A1').font={bold:true,size:16,color:{argb:GRN}};
   const hr=sum.getRow(3);hr.values=['STT','Mã','Ngày lập','Khách hàng','Tên mẫu','Giá vốn','Giá bán','Lợi nhuận','Biên LN'];for(let i=1;i<=9;i++){hr.getCell(i).font={bold:true,color:{argb:'FFFFFFFF'}};hr.getCell(i).fill=fill(GRN)}
   refs.forEach((x,i)=>{const r=4+i,row=sum.getRow(r),s=`'${x.k}'!`;row.getCell(1).value=i+1;row.getCell(2).value={text:x.h.code,hyperlink:`#'${x.k}'!A1`};row.getCell(2).font={color:{argb:'FF1F4D3A'},underline:true};
    row.getCell(3).value=fmtD(x.h.ts);row.getCell(4).value=x.h.customer||'Khách lẻ';row.getCell(5).value=x.h.name||'';
    row.getCell(6).value=x.c.costKnown===false?'Chưa đủ giá vốn':{formula:s+x.cost,result:x.c.cost};row.getCell(7).value={formula:s+x.sell,result:x.c.sell};row.getCell(8).value=x.c.costKnown===false?'Chưa đủ giá vốn':{formula:`G${r}-F${r}`,result:x.c.profit};row.getCell(9).value=x.c.costKnown===false?'':{formula:`IF(G${r}=0,0,H${r}/G${r})`,result:x.c.sell?x.c.profit/x.c.sell:0};
    [6,7,8].forEach(j=>row.getCell(j).numFmt='#,##0');row.getCell(9).numFmt='0.0%'});
   const tr=4+refs.length,row=sum.getRow(tr);row.getCell(5).value='TỔNG CỘNG';row.font={bold:true};
   ['F','G','H'].forEach((L,j)=>{row.getCell(6+j).value={formula:`SUM(${L}4:${L}${tr-1})`};row.getCell(6+j).numFmt='#,##0'});
   if(refs.some(x=>x.c.costKnown===false)){row.getCell(6).value='Chưa đủ giá vốn';row.getCell(8).value='Chưa đủ giá vốn';row.getCell(9).value='';}else row.getCell(9).value={formula:`IF(G${tr}=0,0,H${tr}/G${tr})`};row.getCell(9).numFmt='0.0%';sum.views=[{state:'frozen',ySplit:3}]}
  const buf=await wb.xlsx.writeBuffer();
  await saveFile(fname,new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));toast('Đã xuất '+fname)}
 catch(e){toast('Xuất Excel không thành công, hãy thử lại.')}
}
 return exportX(list,fname);
};
