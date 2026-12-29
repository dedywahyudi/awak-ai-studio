import { existsSync } from 'node:fs';
import path from 'node:path';
import { createElement as h, type ReactNode } from 'react';
import { Document, Font, Image, Page, StyleSheet, Text, View, renderToBuffer, type Styles } from '@react-pdf/renderer';
import { formatDate, formatRupiah } from './billing.ts';
import { terbilang, type InvoiceContent } from './invoices.ts';

type Style = Styles[string];

/**
 * The invoice as an A4 PDF. Server only. No JSX, so the tests can load this file directly.
 * The logo needs public/images/logo-wordmark.png on the server: see outputFileTracingIncludes in next.config.mjs.
 */
const LOGO = path.join(process.cwd(), 'public/images/logo-wordmark.png');

// Never hyphenate names or words, except ones too long for any column.
Font.registerHyphenationCallback((word) => (word.length > 24 ? word.match(/.{1,12}/g) ?? [word] : [word]));

const muted = '#5b6472';
const s = StyleSheet.create({
  page: { paddingTop: 36, paddingBottom: 56, fontFamily: 'Helvetica', fontSize: 10, lineHeight: 1.45, color: '#10151f' },
  // Dark, because the logo has white text.
  band: { marginTop: -36, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#070b14', color: '#ffffff', paddingHorizontal: 40, paddingVertical: 18 },
  logo: { width: 118 },
  brand: { fontFamily: 'Helvetica-Bold', fontSize: 16 },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 20, letterSpacing: 1.5 },
  body: { paddingHorizontal: 40, paddingTop: 24, flexDirection: 'column', gap: 18 },
  columns: { flexDirection: 'row', gap: 24 },
  column: { flex: 1 },
  label: { color: muted, fontSize: 8.5, marginBottom: 2 },
  bold: { fontFamily: 'Helvetica-Bold' },
  row: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: '#d9dee6', paddingVertical: 6, gap: 8 },
  head: { fontFamily: 'Helvetica-Bold', fontSize: 9, borderBottomColor: '#10151f' },
  what: { flex: 1 },
  qty: { width: 44, textAlign: 'right' },
  money: { width: 104, textAlign: 'right' },
  sums: { alignSelf: 'flex-end', width: 290 },
  sum: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2.5 },
  total: { borderTopWidth: 1, borderTopColor: '#10151f', marginTop: 4, paddingTop: 6, fontFamily: 'Helvetica-Bold', fontSize: 12 },
  footer: { position: 'absolute', left: 40, right: 40, top: 806, color: muted, fontSize: 8 },
  mark: { position: 'absolute', top: 360, left: 0, right: 0, textAlign: 'center', fontFamily: 'Helvetica-Bold', fontSize: 84, lineHeight: 1, color: '#f3d3d3', transform: 'rotate(-28deg)' },
});

/** Long addresses break without a hyphen, which a client could copy along. */
const breakLong = (line: string) => line.replace(/\S{36}(?=\S)/g, '$&\n');

const text = (style: Style | null, ...children: ReactNode[]) => h(Text, { style: style ?? {} }, ...children);
const block = (label: string, ...lines: (string | null | false)[]) =>
  h(View, { style: s.column }, text(s.label, label), ...lines.filter(Boolean).map((line, i) => h(Text, { key: i, style: i === 0 ? s.bold : {} }, breakLong(line as string))));
const sum = (label: string, amount: number, style: Style = {}) => h(View, { style: [s.sum, style], key: label }, text(null, label), text(null, formatRupiah(amount)));

export function renderInvoice(c: InvoiceContent, mark: 'DRAF' | 'DIBATALKAN' | null, logo = LOGO): Promise<Buffer> {
  const { sender, client, bank, tax } = c;
  return renderToBuffer(
    h(
      Document,
      { title: c.number ?? 'Draf invoice', author: sender.name, language: 'id' },
      h(
        Page,
        { size: 'A4', style: s.page },
        mark && h(Text, { style: s.mark, fixed: true }, mark),
        h(Text, { style: s.footer, fixed: true }, 'Dokumen ini bukan faktur pajak.'),
        h(Text, {
          style: [s.footer, { textAlign: 'right' }],
          fixed: true,
          render: ({ pageNumber, totalPages }: { pageNumber: number; totalPages: number }) => (totalPages > 1 ? `Halaman ${pageNumber} dari ${totalPages}` : ''),
        }),
        h(View, { style: s.band }, existsSync(logo) ? h(Image, { src: logo, style: s.logo }) : text(s.brand, sender.name), text(s.title, 'INVOICE')),
        h(
          View,
          { style: s.body },
          h(
            View,
            { style: s.columns },
            block('Nomor', c.number ?? 'Diberikan saat disetujui'),
            block('Tanggal', c.date ? formatDate(c.date) : '-'),
            block('Jatuh tempo', formatDate(c.dueDate)),
          ),
          h(
            View,
            { style: s.columns },
            block('Dari', sender.name, sender.address, sender.contact, sender.npwp && `NPWP: ${sender.npwp}`),
            block('Untuk', client.businessName || client.name, client.businessName && client.name, client.npwp && `NPWP: ${client.npwp}`),
          ),
          h(
            View,
            null,
            h(View, { style: [s.row, s.head], fixed: true }, text(s.what, 'Rincian'), text(s.qty, 'Jumlah'), text(s.money, 'Harga'), text(s.money, 'Total')),
            ...c.lines.map((l, i) =>
              h(
                View,
                { key: i, style: s.row, wrap: false },
                text(s.what, l.description),
                text(s.qty, l.qty.toLocaleString('id-ID')),
                text(s.money, formatRupiah(l.price)),
                text(s.money, formatRupiah(l.qty * l.price)),
              ),
            ),
          ),
          h(
            View,
            { wrap: false },
            h(
              View,
              { style: s.sums },
              tax && sum('Subtotal', c.subtotal),
              tax && sum(`DPP nilai lain (${tax.num}/${tax.den} x subtotal)`, tax.dpp),
              tax && sum(`PPN ${tax.rate}% x DPP nilai lain`, tax.ppn),
              sum('Total', c.total, s.total),
            ),
            h(View, { style: { marginTop: 10 } }, text(s.label, 'Terbilang'), text(null, terbilang(c.total))),
          ),
          h(View, { wrap: false }, text(s.label, 'Pembayaran melalui transfer ke'), text(s.bold, `${bank.name} ${bank.number}`), text(null, `a.n. ${bank.holder}`)),
          c.note ? h(View, { wrap: false }, text(s.label, 'Catatan'), text(null, c.note)) : null,
        ),
      ),
    ),
  );
}
