'use strict';
const {recipeFlowerColors,colorLabel}=require('./flower-colors.cjs');
const canonicalItems=items=>JSON.stringify(items.map(i=>({productId:i.productId,quantity:i.quantity??i.qty})).sort((a,b)=>a.productId.localeCompare(b.productId)));
async function unifyAdminData(c){
 if((await c.query('SELECT version FROM migrations WHERE version=6')).rows.length)return false;
 if(!(await c.query("SELECT id FROM internal_imports WHERE id='legacy-json-v1'")).rows.length)return false;
 const recipes=(await c.query('SELECT id,data FROM recipes ORDER BY id')).rows;
 const documents=(await c.query('SELECT name,data FROM internal_documents')).rows;
 await c.query('INSERT INTO catalog_migration_backups(version,snapshot) VALUES(6,$1::jsonb)',[JSON.stringify({recipes,documents})]);
 const original=documents.find(d=>d.name==='templates.json')?.data.items||[];
 const byId=new Map(recipes.map(r=>[r.id,r.data])),used=new Set(byId.keys());
 for(const t of original){
  const existing=byId.get(t.id);
  if(existing?.deletedAt)continue; // An explicit deletion in the newer admin must stay deleted.
  const same=existing&&existing.name===t.name&&existing.subtitle===t.description&&existing.image===t.img&&existing.laborMode===t.laborMode&&existing.occasion===t.occasion&&existing.colors===t.colors&&canonicalItems(existing.items)===canonicalItems(t.lines);
  let id=t.id;
  if(existing&&!same){let n=1;do{id=t.id.slice(0,60)+'-noi-bo'+(n===1?'':'-'+n);n++;}while(used.has(id));}
  const details={steps:t.steps||'',notes:t.notes||'',verified:!!t.verified,optionalProductIds:t.lines.filter(l=>!l.required).map(l=>l.productId),legacyId:t.id,...(existing&&!same?{conflict:true}:{})};
  const next=same?{...existing,staffPublished:t.status==='published',internalDetails:details}:{id,name:t.name,subtitle:t.description||'',occasion:t.occasion||'',space:'',colors:t.colors||'',image:t.img||'',published:false,staffPublished:t.status==='published',featured:false,reviewed:false,laborMode:t.laborMode,items:t.lines.map(l=>({productId:l.productId,quantity:l.qty})),internalDetails:details};
  await c.query('INSERT INTO recipes(id,data) VALUES($1,$2::jsonb) ON CONFLICT(id) DO UPDATE SET data=EXCLUDED.data',[id,JSON.stringify(next)]);used.add(id);
 }
 await c.query("UPDATE settings SET data=jsonb_set(jsonb_set(data,'{revision}',to_jsonb((data->>'revision')::integer+1)),'{sharedUpdatedAt}',to_jsonb($1::bigint)) WHERE id=1",[Date.now()]);
 await c.query('INSERT INTO migrations(version) VALUES(6)');
 return true;
}
function staffTemplate(r,origin,products){
 return {id:r.id,name:r.name,description:r.subtitle||'',occasion:r.occasion||'',colors:colorLabel(recipeFlowerColors(r,products).ids),img:r.image?.startsWith('/images/')?origin+r.image:r.image||'',status:(r.staffPublished??r.published)?'published':'draft',updatedAt:0,verified:!!r.internalDetails?.verified,steps:r.internalDetails?.steps||'',notes:r.internalDetails?.notes||'',laborMode:r.laborMode,lines:r.items.map(i=>({productId:i.productId,qty:i.quantity,required:!r.internalDetails?.optionalProductIds?.includes(i.productId)}))};
}
module.exports={unifyAdminData,staffTemplate};
