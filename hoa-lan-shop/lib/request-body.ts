import {fail} from './errors';
export async function limitedBody(request:Request,limit:number){
 const length=request.headers.get('content-length');if(length&&Number(length)>limit)fail('Yêu cầu quá lớn.',413);
 if(!request.body)return new Uint8Array();const reader=request.body.getReader(),chunks:Uint8Array[]=[];let total=0;
 try{while(true){const result=await reader.read();if(result.done)break;total+=result.value.length;if(total>limit){await reader.cancel();fail('Yêu cầu quá lớn.',413);}chunks.push(result.value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return bytes;
}
