import { invoiceDeps } from '@/lib/invoice-deps';
import { invoicePdf, loadInvoice } from '@/lib/invoice-runner';
import { buildContent } from '@/lib/invoices';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** The invoice PDF, for the signed-in owner only. A draft is made on the spot and marked DRAF. */
export async function GET(_request: Request, { params }: { params: { id: string } }) {
  await requireAdmin();
  const db = getServiceClient();
  if (!db || !/^[0-9a-f-]{36}$/i.test(params.id)) return new Response('Invoice tidak ditemukan.', { status: 404 });
  try {
    const found = await loadInvoice(db, params.id);
    if (!found) return new Response('Invoice tidak ditemukan.', { status: 404 });
    const { invoice, bill, client, settings } = found;
    const deps = invoiceDeps(db);
    const bytes =
      invoice.status === 'draft'
        ? await deps.render(buildContent(bill, client, settings, invoice.lines, invoice.note), 'DRAF')
        : await invoicePdf(deps, invoice);
    return new Response(new Uint8Array(bytes), {
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `inline; filename="${invoice.number ?? 'draf-invoice'}.pdf"`,
        'cache-control': 'private, no-store',
      },
    });
  } catch (e) {
    console.error('Invoice PDF failed:', e instanceof Error ? e.message : 'unknown');
    return new Response('PDF gagal dibuat. Coba lagi.', { status: 500 });
  }
}
