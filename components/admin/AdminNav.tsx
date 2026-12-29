'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Container } from '@/components/ui/Section';
import { cn } from '@/lib/utils';

const items = [
  { href: '/admin', label: 'Tulisan', match: (p: string) => p === '/admin' || p.startsWith('/admin/posts') },
  { href: '/admin/lead', label: 'Lead', match: (p: string) => p.startsWith('/admin/lead') },
  { href: '/admin/tagihan', label: 'Tagihan', match: (p: string) => p.startsWith('/admin/tagihan') },
  { href: '/admin/pesan', label: 'Pesan', match: (p: string) => p.startsWith('/admin/pesan') },
  { href: '/admin/sosial', label: 'Media Sosial', match: (p: string) => p.startsWith('/admin/sosial') },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <Container className="mb-8 max-w-5xl">
      <nav aria-label="Admin" className="flex gap-1 overflow-x-auto border-b border-line">
        {items.map((i) => {
          const active = i.match(path);
          return (
            <Link
              key={i.href}
              href={i.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center whitespace-nowrap border-b-2 px-4 font-display text-[15px] font-bold',
                active ? 'border-accent text-strong' : 'border-transparent text-muted hover:text-strong',
              )}
            >
              {i.label}
            </Link>
          );
        })}
      </nav>
    </Container>
  );
}
