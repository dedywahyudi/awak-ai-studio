import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Container } from '@/components/ui/Section';
import { ClientForm } from '@/components/admin/BillingForms';
import { requireAdmin } from '@/lib/supabase/auth';

export default async function NewClientPage() {
  await requireAdmin();
  return (
    <Container className="flex max-w-4xl flex-col gap-6">
      <Link href="/admin/tagihan" className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-link hover:text-white">
        <ArrowLeft size={16} aria-hidden="true" /> Semua tagihan
      </Link>
      <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-strong">Klien baru</h1>
      <p className="text-sm text-muted">Simpan klien dulu, lalu tambahkan tagihannya.</p>
      <ClientForm client={null} />
    </Container>
  );
}
