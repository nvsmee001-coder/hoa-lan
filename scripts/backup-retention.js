'use strict';
const fs=require('node:fs');const path=require('node:path');
// Authorized by the owner: only verified hoa-lan deployment backups, always keep initial JSON import.
function finishBackup(directory){fs.writeFileSync(path.join(directory,'deployment-complete.json'),JSON.stringify({project:'hoa-lan',complete:true}),{mode:0o600});}
function pruneBackups(folder,keep=2){
 const base=fs.realpathSync(folder);if(path.basename(base)!=='hoa-lan-common'||keep<2)throw new Error('Thư mục hoặc số bản backup chưa hợp lệ.');
 const candidates=fs.readdirSync(base,{withFileTypes:true}).filter(d=>d.isDirectory()&&/^\d{4}-\d{2}-\d{2}T[\d.:-]+Z$/.test(d.name)).map(d=>path.join(base,d.name)).filter(dir=>{try{if(fs.lstatSync(dir).isSymbolicLink()||path.dirname(fs.realpathSync(dir))!==base||fs.existsSync(path.join(dir,'legacy-json.tar.gz')))return false;const marker=JSON.parse(fs.readFileSync(path.join(dir,'deployment-complete.json'),'utf8'));return marker.project==='hoa-lan'&&marker.complete===true&&fs.existsSync(path.join(dir,'database.dump'));}catch{return false;}}).sort().reverse();
 let count=0;for(const dir of candidates.slice(keep)){const resolved=fs.realpathSync(dir);if(path.dirname(resolved)!==base||path.resolve(dir)!==resolved||fs.lstatSync(dir).isSymbolicLink())throw new Error('Đường dẫn backup thay đổi; giữ lại để đối chiếu.');fs.rmSync(resolved,{recursive:true});count++;}return count;
}
module.exports={finishBackup,pruneBackups};
