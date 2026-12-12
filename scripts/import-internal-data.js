'use strict';
const {open,importLegacy}=require('../postgres-store');
async function main(){
  if(!process.env.DATABASE_URL||!process.env.DATA_DIR)throw new Error('Cần DATABASE_URL và DATA_DIR trỏ vào JSON cũ.');
  const store=await open({requireImport:false});
  try{console.log(JSON.stringify(await importLegacy({db:store.db,dataDir:process.env.DATA_DIR})));}
  finally{await store.close();}
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
