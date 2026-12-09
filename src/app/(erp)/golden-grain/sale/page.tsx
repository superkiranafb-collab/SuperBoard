import {goldenGrainAccess} from '@/lib/golden-grain/access';
import NewOrderPage from '../../sales/new/page';
import Link from 'next/link';
export const dynamic='force-dynamic';
export default async function GoldenGrainSale(){await goldenGrainAccess();return <><Link href="/golden-grain" className="mb-4 inline-block text-sm font-semibold">← Golden Grain Ledger</Link><NewOrderPage/></>}
