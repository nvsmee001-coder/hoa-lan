'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {rewrite}=require('../scripts/repair-dathoa-proxy');
const other=`# Chú thích 🪴 server { không phải block
server {
  listen 80 default_server;
  server_name _;
  location / { try_files $uri $uri/ =404; }
}
server {
  listen 443 ssl;
  server_name landalat.smee.vn;
  location / { proxy_pass http://127.0.0.1:3002; }
}
`;
const target=`server {
  listen 443 ssl;
  listen [::]:443 ssl;
  server_name dathoa.smee.vn; # managed by Certbot
  root /var/www/html;
  ssl_certificate /etc/letsencrypt/live/dathoa.smee.vn/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/dathoa.smee.vn/privkey.pem;
  location / { try_files $uri $uri/ =404; }
}
`;
const redirect=`server {
  if ($host = dathoa.smee.vn) { return 301 https://$host$request_uri; }
  listen 80;
  server_name dathoa.smee.vn;
  return 404;
}
`;
test('Chỉ sửa location của TLS dathoa, giữ default/landalat/chứng chỉ/redirect và chạy lại không đổi',()=>{
 const source=other+target+redirect,result=rewrite(source);
 assert.equal(result.changed,true);assert.ok(result.text.startsWith(other));assert.ok(result.text.endsWith(redirect));
 assert.ok(result.text.includes('ssl_certificate /etc/letsencrypt/live/dathoa.smee.vn/fullchain.pem;'));
 assert.equal((result.text.match(/proxy_pass http:\/\/127\.0\.0\.1:3202;/g)||[]).length,1);
 assert.ok(result.text.includes('proxy_set_header Host $host;'));
 assert.deepEqual(rewrite(result.text),{text:result.text,changed:false});
});
test('Từ chối cấu hình mơ hồ, dùng chung domain hoặc đang proxy tới app khác',()=>{
 assert.throws(()=>rewrite(other));assert.throws(()=>rewrite(other+target+target));
 assert.throws(()=>rewrite(target.replace('server_name dathoa.smee.vn;','server_name dathoa.smee.vn other.smee.vn;')));
 assert.throws(()=>rewrite(target.replace('try_files $uri $uri/ =404;','proxy_pass http://127.0.0.1:9999;')));
});
