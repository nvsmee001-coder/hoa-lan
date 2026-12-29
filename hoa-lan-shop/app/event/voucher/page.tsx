import type {Metadata} from 'next';
import {publicVoucherEvent} from '@/lib/shop';
import {VoucherEventClient} from '@/components/voucher-event';

export const dynamic='force-dynamic';
export const runtime='nodejs';

export const metadata:Metadata={
  title:'Ưu đãi dành riêng — Van Orchids',
  description:'Chọn tầm chậu hoa lan mong muốn và đăng ký nhận mã voucher ưu đãi cá nhân từ Van Orchids.'
};

export default async function VoucherEventPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const params=await searchParams;
  const pick=(k:string)=>{const v=params[k];return Array.isArray(v)?v[0]||'':v||'';};
  const typeId=pick('type')||pick('v');
  const source=pick('src')||pick('source')||'direct';
  const data=await publicVoucherEvent(typeId);
  return (
    <VoucherEventClient
      shop={data.shop}
      eventConfig={data.eventConfig}
      hasInviteCard={data.hasInviteCard}
      sourceVoucherTypeId={data.sourceVoucherTypeId||typeId}
      sourceChannel={source}
    />
  );
}
