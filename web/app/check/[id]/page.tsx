import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CheckView } from '../../../components/CheckView';
type Props = { params: Promise<{ id: string }> };
export const generateMetadata = async ({ params }: Props): Promise<Metadata> => ({ title: 'Check No. ' + (await params).id });
export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!/^[1-9]\d{0,8}$/.test(id)) notFound();
  return <CheckView id={Number(id)} />;
}
