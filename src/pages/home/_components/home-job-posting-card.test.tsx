import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import { exampleHome } from '../_storybook/fixtures';
import { HomeJobPostingCard } from './home-job-posting-card';

afterEach(cleanup);

it('서버에 없는 서류·면접 행 없이 공고 요약과 공고별 이동 동작을 보인다', async () => {
  const user = userEvent.setup();
  const [posting] = exampleHome.postings.data.postings;
  const onContinue = vi.fn();
  const { container, rerender } = render(
    <HomeJobPostingCard posting={posting} onContinue={onContinue} />,
  );

  expect(screen.getByText(posting.companyName)).toBeVisible();
  expect(screen.getByRole('heading', { level: 3, name: posting.positionName })).toBeVisible();
  expect(container.querySelector('dl')).toBeNull();
  expect(screen.queryByText(/지원서류|AI 모의면접/)).not.toBeInTheDocument();
  await user.click(
    screen.getByRole('button', { name: '카카오페이 AI 서비스 기획 이어서 준비하기' }),
  );
  expect(onContinue).toHaveBeenCalledExactlyOnceWith(posting.id);

  rerender(<HomeJobPostingCard posting={posting} />);
  expect(
    screen.getByRole('button', { name: '카카오페이 AI 서비스 기획 이어서 준비하기' }),
  ).toBeDisabled();
});
