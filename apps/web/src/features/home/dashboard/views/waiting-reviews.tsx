'use client';

import type { WaitingPullRequest } from '@/shared/api/contracts';

import { useWaitingReviewsViewModel } from '../view-models/use-waiting-reviews-view-model';
import { EmptyLine, HomeBlock, HomeLine, ToneIcon } from './home-card';
import { Paged } from './home-paging';
import { HomeRow, HomeRowList } from './persona-blocks';

const READY = { loading: false, error: null };

function WaitingLine({ item }: Readonly<{ item: WaitingPullRequest }>) {
  const route = `${item.headRef} → ${item.baseRef}`;
  const outdated = item.state === 'outdated';
  return (
    <HomeLine
      href={`/projects/${encodeURIComponent(item.projectId)}#pulls`}
      icon={
        <ToneIcon
          tone="warn"
          label={outdated ? 'New commits to review' : 'Waiting for your review'}
        />
      }
      title={`#${String(item.number)} ${item.title}`}
      detail={outdated ? `${route}, new commits` : route}
      tip={`${item.repository} in ${item.projectName}`}
    />
  );
}

export function WaitingReviews({
  workspaceId,
  refreshKey,
  reduced,
}: Readonly<{
  workspaceId: string | null;
  refreshKey: number;
  reduced: boolean | null;
}>) {
  const { items, incomplete } = useWaitingReviewsViewModel(
    workspaceId,
    refreshKey,
  );
  if (items.length === 0 && !incomplete) return null;
  return (
    <HomeBlock
      id="waiting-reviews"
      title="Waiting for your review"
      note={
        incomplete
          ? 'Some repositories could not be read. Refresh to retry.'
          : null
      }
      state={READY}
      reduced={reduced}
      order={1}
    >
      {items.length ? (
        <Paged items={items} rows="third" label="Review pages">
          {(shown) => (
            <HomeRowList
              label="Pull requests waiting for your review"
              reduced={reduced}
            >
              {shown.map((item) => (
                <HomeRow
                  key={`${item.projectId}-${String(item.number)}`}
                  reduced={reduced}
                >
                  <WaitingLine item={item} />
                </HomeRow>
              ))}
            </HomeRowList>
          )}
        </Paged>
      ) : (
        <EmptyLine>Nothing to show yet.</EmptyLine>
      )}
    </HomeBlock>
  );
}
