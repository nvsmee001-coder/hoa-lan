'use client';
import {customerGroups,groupNames} from '@/lib/types';
import {guideFor} from '@/lib/shared/selection-guidance.cjs';
export function SelectionGuidesEditor({value,field}:{value:any;field:(key:string,value:unknown)=>void}){return <section className="base-rule-editor"><h3>Hướng dẫn chọn thành phần</h3><p>Mỗi nhóm chỉ cần vài câu ngắn. Để trống để ẩn hướng dẫn của nhóm đó.</p>{customerGroups.map(group=><label key={group}>{groupNames[group]}<textarea name={'selectionGuide_'+group} rows={2} maxLength={1000} value={guideFor(value,group)} onChange={e=>field('selectionGuides',{...Object.fromEntries(customerGroups.map(g=>[g,guideFor(value,g)])),[group]:e.target.value})}/></label>)}</section>;}
