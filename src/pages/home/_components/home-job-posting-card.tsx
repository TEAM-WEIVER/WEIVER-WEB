import { JobPostingCard } from '@/components/common/job-posting-card';

import type { HomeJobPosting } from '../_types/home';

type HomeJobPostingCardProps = {
  posting: HomeJobPosting;
  onContinue?: (id: string) => void;
};

export function HomeJobPostingCard({ posting, onContinue }: HomeJobPostingCardProps) {
  return (
    <JobPostingCard
      companyName={posting.companyName}
      positionName={posting.positionName}
      headingAs="h3"
      actionLabel="이어서 준비하기"
      onAction={onContinue && (() => onContinue(posting.id))}
    />
  );
}
