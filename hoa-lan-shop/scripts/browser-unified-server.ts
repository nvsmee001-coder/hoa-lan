// Test-only host: both HTTP apps share one temporary PGlite connection in this process.
// Production continues to use two independent PM2 processes and real PostgreSQL.
import fs from 'node:fs/promises';import path from 'node:path';import os from 'node:os';import http from 'node:http';
import {createRequire} from 'node:module';import {randomBytes,scryptSync} from 'node:crypto';
import next from 'next';import {database} from '../lib/db';
async function main(){
 const folder=path.resolve(process.env.BROWSER_FIXTURE_DIR||'');
 if(process.env.BROWSER_FIXTURE_SERVER!=='1'||process.env.DATABASE_URL||path.dirname(folder)!==os.tmpdir()||!path.basename(folder).startsWith('shop-browser-'))throw new Error('This server requires browser-check temporary data.');
 const require=createRequire(import.meta.url),legacyStore=require('../../postgres-store'),{createApp}=require('../../server');
 const legacy=path.join(folder,'legacy');await fs.mkdir(legacy,{recursive:true});const salt=randomBytes(16).toString('hex');
 const source=path.resolve(process.cwd(),'..');
 for(const [file,seed]of [['catalog.json','catalog.seed.json'],['guides.json','guides.seed.json'],['templates.json','templates.seed.json']])await fs.copyFile(path.join(source,seed),path.join(legacy,file));
 await fs.writeFile(path.join(legacy,'admin.json'),JSON.stringify({salt,hash:scryptSync('old-internal-only',salt,64).toString('hex')}));await fs.writeFile(path.join(legacy,'quotes.json'),'[]');
 const db=await database();await legacyStore.importLegacy({db,dataDir:legacy});
 const shopPort=Number(process.argv[2]),internalPort=Number(process.argv[3]);
 const app=next({dev:false,hostname:'127.0.0.1',port:shopPort});await app.prepare();
 http.createServer(app.getRequestHandler()).listen(shopPort,'127.0.0.1');
 const internal=await createApp({store:await legacyStore.open({db})});internal.listen(internalPort,'127.0.0.1');
 console.log('Browser fixture ready on '+shopPort+' and '+internalPort);
}
main().catch(error=>{console.error(error);process.exitCode=1;});
