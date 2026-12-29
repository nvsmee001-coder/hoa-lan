import type {Metadata} from 'next';
import {publicVoucherEvent} from '@/lib/shop';
import {VoucherEventClient} from '@/components/voucher-event';

export const dynamic='force-dynamic';
export const runtime='nodejs';

export const metadata:Metadata={
  title:'Đăng ký nhận Voucher ưu đãi — Hoa Lan',
  description:'Quét QR đăng ký nhận mã voucher ưu đãi cá nhân dành cho khách lẻ, doanh nghiệp và đối tác đại lý.'
};

export default async function VoucherEventPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const params=await searchParams;
  const pick=(k:string)=>{const v=params[k];return Array.isArray(v)?v[0]||'':v||'';};
  const typeId=pick('type')||pick('v');
  const source=pick('src')||pick('source')||'direct';
  const data=await publicVoucherEvent(typeId);
  return <VoucherEventClient shop={data.shop} voucherTypes={data.voucherTypes} initialTypeId={data.highlightedTypeId||typeId} sourceChannel={source}/>;
}
