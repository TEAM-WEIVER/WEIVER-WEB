import { SectionHeading } from '@/components/common/section-heading';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

type PostingLoadStateProps = {
  status: 'loading' | 'error';
  onRetry: () => void;
  /** 불러오는 대상. 기본은 공고 */
  subject?: string;
};

/** 공고(또는 공고의 서류)를 확인해야 진입할 수 있는 화면의 로딩·실패 상태 */
export function PostingLoadState({ status, onRetry, subject = '공고' }: PostingLoadStateProps) {
  if (status === 'loading')
    return (
      <main
        className="flex min-h-60 items-center justify-center gap-3"
        role="status"
        aria-label={`${subject} 불러오는 중`}
      >
        <Spinner />
        {subject}를 불러오고 있어요.
      </main>
    );
  return (
    <main className="mx-auto max-w-[1440px] space-y-4 px-6 py-10">
      <div role="alert">
        <SectionHeading
          as="h1"
          title={`${subject}를 불러오지 못했어요.`}
          description="잠시 후 다시 시도해주세요."
        />
      </div>
      <Button type="button" onClick={onRetry} className="text-sm">
        다시 시도
      </Button>
    </main>
  );
}
