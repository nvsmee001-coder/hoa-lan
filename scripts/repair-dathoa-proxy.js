'use strict';
// Chỉ đổi location / trong TLS server dành riêng cho dathoa, không đổi default/các domain khác.
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
function codeOnly(source){
  const out=source.split('');let quote='',comment=false;
  for(let i=0;i<source.length;i++){
    const ch=source[i];
    if(comment){if(ch==='\n')comment=false;else out[i]=' ';continue;}
    if(quote){out[i]=ch==='\n'?'\n':' ';if(ch==='\\'){if(i+1<source.length)out[++i]=' ';}else if(ch===quote)quote='';continue;}
    if(ch==='#'){comment=true;out[i]=' ';}else if(ch==='"'||ch==="'"){quote=ch;out[i]=' ';}
  }
  return out.join('');
}
function endBrace(code,start){let depth=0;for(let i=start;i<code.length;i++){if(code[i]==='{')depth++;if(code[i]==='}'&&!--depth)return i+1;}throw new Error('Cấu hình có dấu ngoặc chưa đóng.');}
function rewrite(source){
  const code=codeOnly(source),servers=[];
  for(const match of code.matchAll(/\bserver\s*\{/g)){
    const open=code.indexOf('{',match.index),end=endBrace(code,open),block=code.slice(open+1,end-1);
    const names=[...block.matchAll(/\bserver_name\s+([^;]*);/g)];
    if(names.length!==1)continue;
    const raw=source.slice(open+1+names[0].index,open+1+names[0].index+names[0][0].length);
    const nameText=raw.replace(/#[^\n]*/g,'').replace(/^\s*server_name\s+/,'').replace(/;\s*$/,'').trim();
    const hosts=nameText.split(/\s+/).map(s=>s.replace(/^['"]|['"]$/g,''));
    if(!hosts.includes('dathoa.smee.vn'))continue;
    if(hosts.length!==1)throw new Error('dathoa dùng chung server block với domain khác; không tự sửa.');
    if(!/\blisten\s+[^;]*\b443\b[^;]*;/.test(block))continue;
    servers.push({open,end,block});
  }
  if(servers.length!==1)throw new Error('Cần đúng một TLS server block riêng cho dathoa trong file default.');
  const server=servers[0],locations=[...server.block.matchAll(/\blocation\s+(?:=\s+)?\/\s*\{/g)];
  if(locations.length!==1)throw new Error('Không xác định được duy nhất location / của dathoa.');
  const start=server.open+1+locations[0].index,open=code.indexOf('{',start),end=endBrace(code,open),location=code.slice(start,end);
  if(/\bproxy_pass\s+http:\/\/127\.0\.0\.1:3202\s*;/.test(location))return {text:source,changed:false};
  if(!/\btry_files\s+/.test(location)||/\bproxy_pass\s+/.test(location))throw new Error('location / không phải trang mặc định try_files; không tự ghi đè proxy hiện có.');
  const replacement=`location / {
        proxy_pass http://127.0.0.1:3202;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        client_max_body_size 1m;
    }`;
  return {text:source.slice(0,start)+replacement+source.slice(end),changed:true};
}
function atomic(file,text,stat){const tmp=file+'.hoa-lan-'+process.pid+'.tmp';try{fs.writeFileSync(tmp,text,{flag:'wx',mode:stat.mode&0o777});fs.chmodSync(tmp,stat.mode&0o777);fs.chownSync(tmp,stat.uid,stat.gid);fs.renameSync(tmp,file);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}}
function command(name,args){const r=spawnSync(name,args,{encoding:'utf8'});if(r.status!==0)throw new Error((r.stderr||r.stdout||r.error?.message||name+' thất bại').trim());}
function main(){
  if(process.platform!=='linux'||process.getuid()!==0)throw new Error('Chạy script này trên VPS Linux bằng sudo.');
  const file=fs.realpathSync('/etc/nginx/sites-enabled/default');
  if(!file.startsWith('/etc/nginx/'))throw new Error('File default trỏ ra ngoài /etc/nginx; không sửa.');
  command('nginx',['-t']);
  const source=fs.readFileSync(file,'utf8'),stat=fs.statSync(file),result=rewrite(source);
  if(!result.changed){console.log('Proxy HTTPS dathoa đã đúng cổng 3202.');return;}
  const dir='/var/backups/hoa-lan-nginx';fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const backup=path.join(dir,'default-'+new Date().toISOString().replace(/[:.]/g,'-')+'.conf');fs.writeFileSync(backup,source,{flag:'wx',mode:0o600});
  try{atomic(file,result.text,stat);command('nginx',['-t']);command('systemctl',['reload','nginx']);}
  catch(error){atomic(file,source,stat);try{command('nginx',['-t']);command('systemctl',['reload','nginx']);}catch{}throw new Error('Đã phục hồi cấu hình cũ: '+error.message);}
  console.log('Đã sửa đúng location / HTTPS của dathoa sang 127.0.0.1:3202. Backup: '+backup);
}
if(require.main===module)try{main();}catch(error){console.error(error.message);process.exitCode=1;}
module.exports={rewrite};
