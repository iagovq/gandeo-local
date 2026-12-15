import { redirect } from 'next/navigation';
export default async function LocalHome({params}: {params: Promise<{locale:string}>}) {
  redirect((await params).locale === 'gl' ? '/gl/dashboard' : '/es/dashboard');
}
