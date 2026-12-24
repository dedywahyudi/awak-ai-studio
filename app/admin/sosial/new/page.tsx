import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Container } from '@/components/ui/Section';
import { SocialForm } from '@/components/admin/SocialForm';
import { channelConfigured } from '@/lib/meta';
import { requireAdmin } from '@/lib/supabase/auth';

export default async function NewSocialPostPage() {
  await requireAdmin();
  return (
    <Container className="flex max-w-4xl flex-col gap-6">
      <Link href="/admin/sosial" className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-link hover:text-white">
        <ArrowLeft size={16} aria-hidden="true" /> Semua posting
      </Link>
      <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-strong">Posting baru</h1>
      <SocialForm post={null} connected={{ instagram: channelConfigured('instagram'), facebook: channelConfigured('facebook') }} />
    </Container>
  );
}
