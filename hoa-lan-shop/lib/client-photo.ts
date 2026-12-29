export async function optimizePhoto(file:File,maxBytes=390000):Promise<Blob>{
 if(file.size>25*1024*1024)throw new Error('Ảnh quá lớn. Bạn hãy chọn ảnh dưới 25 MB.');
 let bitmap:ImageBitmap;try{bitmap=await createImageBitmap(file);}catch{throw new Error('Chưa đọc được ảnh này. Hãy dùng ảnh JPG, PNG hoặc WebP, hoặc gửi link tham khảo.');}
 try{let scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');for(let attempt=0;attempt<6;attempt++){canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const context=canvas.getContext('2d');if(!context)throw new Error('Trình duyệt chưa hỗ trợ xử lý ảnh. Bạn có thể gửi link tham khảo.');context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Không xử lý được ảnh.')),'image/jpeg',Math.max(0.5,0.85-attempt*0.07)));if(blob.size<=maxBytes)return blob;scale*=0.75;}throw new Error('Ảnh còn quá lớn. Bạn hãy thử ảnh nhỏ hơn.');}finally{bitmap.close();}
}

export async function optimizeLogo(file:File,maxBytes=390000):Promise<Blob>{
 if(file.size>25*1024*1024)throw new Error('Logo quá lớn. Bạn hãy chọn ảnh dưới 25 MB.');
 if(['image/png','image/webp','image/jpeg'].includes(file.type)&&file.size<=maxBytes)return file;
 let bitmap:ImageBitmap;try{bitmap=await createImageBitmap(file);}catch{throw new Error('Chưa đọc được ảnh logo. Hãy dùng PNG, WebP hoặc JPG.');}
 try{let scale=Math.min(1,900/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');for(let attempt=0;attempt<6;attempt++){canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const context=canvas.getContext('2d');if(!context)throw new Error('Trình duyệt chưa hỗ trợ xử lý ảnh.');context.clearRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Không xử lý được logo.')),'image/png'));if(blob.size<=maxBytes)return blob;scale*=0.72;}return optimizePhoto(file,maxBytes);}finally{bitmap.close();}
}
