import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Container } from '@/components/ui/Section';
import { TopicForm } from '@/components/admin/TopicForm';
import { aiConfigured } from '@/lib/claude';
import { NO_AI, NO_MIGRATION } from '@/lib/content-runner';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';

export const maxDuration = 60; // waits for the AI

export default async function NewContentPage() {
  await requireAdmin();
  const db = getServiceClient();
  const [sets, topics] = db
    ? await Promise.all([
        db.from('content_sets').select('id').limit(1),
        db.from('content_topics').select('id, topic').eq('status', 'queued').order('created_at', { ascending: false }).limit(20),
      ])
    : [null, null];
  const problem = !db ? 'Supabase belum dikonfigurasi.' : sets?.error ? NO_MIGRATION : !aiConfigured() ? NO_AI : null;

  return (
    <Container className="flex max-w-4xl flex-col gap-6">
      <Link href="/admin/sosial" className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-link hover:text-white">
        <ArrowLeft size={16} aria-hidden="true" /> Media sosial
      </Link>
      <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-strong">Buat dengan AI</h1>
      {problem ? (
        <div className="flex flex-col gap-3">
          <p className="text-danger">{problem}</p>
          <Link href="/admin/sosial/new" className="inline-flex min-h-11 items-center self-start text-sm text-link hover:text-white">
            Buat posting sendiri
          </Link>
        </div>
      ) : (
        <TopicForm id={randomUUID()} saved={(topics?.data ?? []) as { id: string; topic: string }[]} />
      )}
    </Container>
  );
}
