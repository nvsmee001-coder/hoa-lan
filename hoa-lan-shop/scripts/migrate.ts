import {database,closeDatabase} from '../lib/db';
async function main(){
 try{await database();console.log('Database và migration đã sẵn sàng.');}
 finally{await closeDatabase();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
