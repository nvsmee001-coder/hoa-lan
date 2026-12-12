import Storefront from '@/components/storefront';
import {publicCatalog} from '@/lib/shop';
export const dynamic='force-dynamic';export const runtime='nodejs';
export default async function Page(){return <Storefront initial={await publicCatalog()}/>;}
