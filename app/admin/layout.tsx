import type { Metadata } from 'next';
import { AdminNav } from '@/components/admin/AdminNav';
import { getAdminUser } from '@/lib/supabase/auth';

export const metadata: Metadata = {
  title: { absolute: 'Admin | Awak AI Labs' },
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getAdminUser();
  return (
    <div className="min-h-[70vh] bg-page pb-16 pt-24 md:pt-28">
      {user && <AdminNav />}
      {children}
    </div>
  );
}
