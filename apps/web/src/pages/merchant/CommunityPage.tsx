import { useCallback, useState } from 'react';
import { ShieldCheck, ThumbsUp, Users } from 'lucide-react';
import { merchantRepository } from '@/data/repository';
import { useAsyncData } from '@/hooks/useAsyncData';
import { PillBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';

export function CommunityPage() {
  const loader = useCallback(() => merchantRepository.getCommunityUpdates(), []);
  const { data, loading, error, reload, setData } = useAsyncData(loader);
  const [helpfulIds, setHelpfulIds] = useState<string[]>([]);

  const handleHelpful = async (id: string) => {
    if (helpfulIds.includes(id)) return;
    setHelpfulIds((prev) => [...prev, id]);
    const updated = await merchantRepository.markCommunityHelpful(id);
    setData(updated);
  };

  if (loading) return <LoadingState label="Loading merchant community intelligence..." />;
  if (error || !data) {
    return <ErrorState message={error ?? 'Unable to load community updates.'} onRetry={reload} />;
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-on-surface">Merchant Community</h1>
        <p className="text-sm text-text-secondary">
          Anonymized neighbourhood safety tips and counter-level scam awareness shared across local
          shops.
        </p>
      </div>

      <div className="bg-deep-navy text-on-deep-navy rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary text-on-primary flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Privacy-First Collaboration</h2>
            <p className="text-xs text-text-muted">
              No customer names, phone numbers, or exact shop addresses are ever published in
              community updates.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold w-fit">
          <ShieldCheck className="w-4 h-4 text-safe" />
          Moderated Feed
        </span>
      </div>

      {data.length === 0 ? (
        <EmptyState
          title="No community updates yet"
          description="Safety tips and neighbourhood advisories will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {data.map((post) => {
            const voted = helpfulIds.includes(post.id);
            return (
              <article
                key={post.id}
                className="bg-surface-card border border-outline-variant rounded-xl p-5 shadow-sm flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-text-secondary">
                    <span className="font-semibold text-on-surface">{post.authorLabel}</span> ·{' '}
                    {post.postedAt}
                  </div>
                  <PillBadge
                    tone={
                      post.topic === 'scam_pattern'
                        ? 'warning'
                        : post.topic === 'safety_tip'
                          ? 'safe'
                          : 'info'
                    }
                  >
                    {post.topic.replace('_', ' ')}
                  </PillBadge>
                </div>

                <h3 className="text-base font-semibold text-on-surface">{post.title}</h3>
                <p className="text-sm text-text-secondary">{post.body}</p>

                <div className="pt-2 border-t border-outline-variant flex items-center justify-between">
                  <span className="text-xs font-medium text-text-muted">{post.zone}</span>
                  <button
                    type="button"
                    onClick={() => handleHelpful(post.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      voted
                        ? 'bg-primary-container text-on-primary-container'
                        : 'border border-outline-variant text-on-surface hover:bg-surface-secondary'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    Helpful ({post.helpfulCount})
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
