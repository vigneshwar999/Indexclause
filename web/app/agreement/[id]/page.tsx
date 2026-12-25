import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AgreementView } from '../../../components/AgreementView';
type Props = { params: Promise<{ id: string }> };
export const generateMetadata = async ({ params }: Props): Promise<Metadata> => ({ title: 'Agreement No. ' + (await params).id });
export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!/^[1-9]\d{0,8}$/.test(id)) notFound();
  return <AgreementView id={Number(id)} />;
}
