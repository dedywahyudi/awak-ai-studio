import type { SupabaseClient } from '@supabase/supabase-js';
import { emailConfigured, sendClientEmail, sendOwnerEmail } from '@/lib/email';
import { renderInvoice } from '@/lib/invoice-pdf';
import type { InvoiceDeps } from '@/lib/invoice-runner';
import { sendWhatsAppDocument, whatsappConfigured } from '@/lib/meta';
import { site } from '@/lib/site';

/** Connects lib/invoice-runner.ts to the real services. Server only. */
export function invoiceDeps(db: SupabaseClient): InvoiceDeps {
  const bucket = () => db.storage.from('invoices');
  return {
    db,
    brand: site.name,
    render: renderInvoice,
    store: {
      get: async (path) => {
        const { data } = await bucket().download(path);
        return data ? new Uint8Array(await data.arrayBuffer()) : null;
      },
      put: async (path, bytes) => {
        const { error } = await bucket().upload(path, bytes, { contentType: 'application/pdf' });
        if (error) console.error('Invoice PDF not stored:', error.message);
        return !error;
      },
    },
    sendWhatsApp: sendWhatsAppDocument,
    sendEmail: (mail) => sendClientEmail({ ...mail, replyTo: site.email }),
    whatsappReady: whatsappConfigured(),
    emailReady: emailConfigured(),
    notify: sendOwnerEmail,
  };
}
