(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.LanImages=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 function imageUrl(value){const text=String(value??'').trim();if(text.length>2000)throw new Error('Link ảnh quá dài.');if(!text||/^\/images\/[\w.-]+$/.test(text)||/^\/api\/catalog-media\/[a-f0-9]{64}$/.test(text))return text;let url;try{url=new URL(text);}catch{throw new Error('Link ảnh cần bắt đầu bằng https:// hoặc http://.');}if(!['https:','http:'].includes(url.protocol)||url.username||url.password)throw new Error('Link ảnh không hợp lệ.');const id=['drive.google.com','www.drive.google.com'].includes(url.hostname)&&(url.pathname.match(/\/file\/d\/([\w-]+)/)?.[1]||url.searchParams.get('id'));return id?'https://drive.google.com/thumbnail?id='+encodeURIComponent(id)+'&sz=w1000':url.href;}
 function displayImage(value,origin=''){try{const src=imageUrl(value);return origin&&src.startsWith('/')?origin.replace(/\/$/,'')+src:src;}catch{return '';}}
 return {imageUrl,displayImage};
});
