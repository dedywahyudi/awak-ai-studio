import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { daysLate, settingsComplete, type Bill, type BillingSettings, type BillReminder } from '@/lib/billing';
import { whatsappConfigured } from '@/lib/meta';

export const reminderStatusLabel: Record<BillReminder['status'], string> = {
  sending: 'Sedang dikirim',
  sent: 'Terkirim',
  delivered: 'Sampai',
  read: 'Dibaca',
  failed: 'Gagal',
};

export function DueBadge({ bill, today }: { bill: Bill; today: string }) {
  if (bill.status === 'paid') return <Badge tone="neutral" size="sm">Lunas</Badge>;
  if (bill.status === 'cancelled') return <Badge tone="neutral" size="sm">Dihentikan</Badge>;
  const late = daysLate(today, bill.due_date);
  if (late > 0) return <Badge tone="outline" size="sm" className="border-danger text-danger">Lewat {late} hari</Badge>;
  if (late === 0) return <Badge tone="popular" size="sm">Hari ini</Badge>;
  return <Badge tone={late >= -7 ? 'soft' : 'neutral'} size="sm">{-late} hari lagi</Badge>;
}

/** Tells the owner why reminders are not going out. */
export function SetupNotice({ settings }: { settings: BillingSettings | null }) {
  const missing = [
    !whatsappConfigured() && 'WhatsApp Business API belum terhubung (WA_PHONE_ID dan WA_TOKEN)',
    !process.env.AUTOMATION_SECRET && 'AUTOMATION_SECRET belum diisi, jadi jadwal otomatis tidak bisa berjalan',
    !settingsComplete(settings) && 'Rekening pembayaran belum lengkap',
  ].filter(Boolean);
  if (!missing.length) return null;
  return (
    <div className="flex flex-col gap-2 rounded-card border border-danger bg-card p-5 text-sm text-body">
      <p className="font-bold text-strong">Pengingat otomatis belum aktif</p>
      <ul className="list-disc pl-5">
        {missing.map((m) => <li key={String(m)}>{m}</li>)}
      </ul>
      <Link href="/admin/tagihan/pengaturan" className="inline-flex min-h-11 items-center self-start font-semibold text-link hover:text-white">
        Buka Pengaturan
      </Link>
    </div>
  );
}
