import { ScrollText } from 'lucide-react';
import { Dialog } from 'radix-ui';

import { Button } from '@/components/ui/button';
import type { EvidenceTurn } from '@/lib/report-view-api';
import { cn } from '@/lib/utils';

export function ScoreBar({
  value,
  max,
  color,
}: {
  value: number | null;
  max: number;
  color: string;
}) {
  if (value === null) return null;
  return (
    <div aria-hidden="true" className="bg-bg-tertiary h-2 overflow-hidden rounded-full">
      <div
        className={cn('h-full rounded-full', color)}
        style={{ width: `${Math.round((value / max) * 100)}%` }}
      />
    </div>
  );
}

/** 역량 근거 문답. 스크립트를 불러오는 중이거나 실패하면 대화상자 안에서만 안내한다. */
export type EvidenceTurns =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'ready'; items: readonly EvidenceTurn[] };

type EvidenceDialogProps = {
  name: string;
  emptyMessage: string;
  quotes?: readonly { id: string; quote: string }[];
  turns?: EvidenceTurns;
};

const dialogText = 'text-body2 text-text-secondary mt-4';

function EvidenceBody({ quotes, turns, emptyMessage }: Omit<EvidenceDialogProps, 'name'>) {
  if (turns?.status === 'loading') {
    return (
      <p role="status" className={dialogText}>
        근거를 불러오고 있어요.
      </p>
    );
  }
  if (turns?.status === 'error') {
    return (
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <p role="alert" className="text-body2 text-text-secondary">
          근거를 불러오지 못했어요.
        </p>
        <Button type="button" variant="outline" className="h-9" onClick={turns.retry}>
          다시 시도
        </Button>
      </div>
    );
  }
  if (turns?.items.length) {
    return (
      <ol className="text-body2 text-text-secondary mt-4 list-decimal space-y-4 pl-6">
        {turns.items.map(({ id, question, answer }) => (
          <li key={id} className="space-y-1">
            <p className="text-text-primary font-semibold wrap-anywhere whitespace-pre-wrap">
              {question}
            </p>
            <blockquote className="wrap-anywhere whitespace-pre-wrap">{answer}</blockquote>
          </li>
        ))}
      </ol>
    );
  }
  if (!turns && quotes?.length) {
    return (
      <ol className="text-body2 text-text-secondary mt-4 list-decimal space-y-3 pl-6">
        {quotes.map(({ id, quote }) => (
          <li key={id}>
            <blockquote className="wrap-anywhere whitespace-pre-wrap">{quote}</blockquote>
          </li>
        ))}
      </ol>
    );
  }
  return <p className={dialogText}>{emptyMessage}</p>;
}

export function EvidenceDialog({ name, ...body }: EvidenceDialogProps) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button
          type="button"
          variant="secondary"
          aria-label={`${name} AI 스크립트 확인하기`}
          className="bg-bg-tertiary text-text-secondary h-10 w-full rounded-lg"
        >
          <ScrollText aria-hidden="true" />
          AI 스크립트 확인하기
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="border-border-light bg-bg-primary fixed top-1/2 left-1/2 z-50 max-h-[80dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border p-5 shadow-lg sm:p-6"
        >
          <Dialog.Title className="text-h3 text-text-primary">{name} 답변 근거</Dialog.Title>
          <EvidenceBody {...body} />
          <Dialog.Close asChild>
            <Button type="button" variant="outline" className="mt-6 w-full">
              닫기
            </Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
