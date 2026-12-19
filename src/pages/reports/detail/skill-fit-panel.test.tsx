import type { ComponentProps } from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { reportAnalysisA, reportAnalysisB } from '@/mocks/fixtures/report-analysis';

import { transcriptA, transcriptB, viewA, viewB, viewOf } from '../_storybook/report-views';
import { SkillFitPanel } from './skill-fit-panel';

afterEach(cleanup);

type Props = ComponentProps<typeof SkillFitPanel>;
const panelA: Props = {
  interviewSessionId: 'a',
  skillFit: viewA.skillFit,
  report: reportAnalysisA,
  transcript: { status: 'ready', data: transcriptA },
  onRetryTranscript: vi.fn(),
};
const panelB: Props = {
  interviewSessionId: 'b',
  skillFit: viewB.skillFit,
  report: reportAnalysisB,
  transcript: { status: 'ready', data: transcriptB },
  onRetryTranscript: vi.fn(),
};

describe('SkillFitPanel', () => {
  it('/report 점수로 미평가 꼭짓점을 건너뛰고 전체 평가가 있을 때만 면을 채운다', () => {
    const { rerender } = render(<SkillFitPanel {...panelA} />);
    const growth = screen.getByRole('article', { name: '성장가능성' });
    expect(within(growth).getByText('4/5점')).toBeVisible();
    expect(within(growth).getByText('실험 결과를 다음 작업에 반영했습니다.')).toBeVisible();
    expect(
      within(screen.getByRole('article', { name: '논리성' })).getByText('미평가'),
    ).toBeVisible();
    const chart = () => screen.getByText('성장가능성', { selector: 'text' }).closest('svg')!;
    expect(chart().querySelectorAll('circle')).toHaveLength(5);
    expect(chart().querySelectorAll('polygon')).toHaveLength(5);
    rerender(<SkillFitPanel {...panelB} />);
    expect(chart().querySelectorAll('circle')).toHaveLength(6);
    expect(chart().querySelectorAll('polygon')).toHaveLength(6);
    expect(screen.getByText('Lv.5 · 5/5점')).toBeVisible();
    expect(screen.getByText('성능 기록에서 병목 원인을 분리했습니다.')).toBeVisible();
  });

  it('보유 스킬 키워드를 현재 프로필 기준으로 보이고 없으면 미제공, 매칭률은 미제공이다', () => {
    const { rerender } = render(<SkillFitPanel {...panelA} />);
    const keywords = screen.getByRole('list', { name: '기술스택 키워드 목록' });
    expect(
      within(keywords)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['React', 'TypeScript']);
    expect(screen.getByText('현재 프로필 기준')).toBeVisible();
    expect(screen.getByText('매칭률').nextElementSibling).toHaveTextContent('미제공');
    rerender(<SkillFitPanel {...panelA} skillFit={{ ...viewA.skillFit, skillTags: [] }} />);
    expect(screen.getByText('보유 스킬 키워드').nextElementSibling).toHaveTextContent('미제공');
    expect(screen.queryByText('현재 프로필 기준')).not.toBeInTheDocument();
  });

  it('역량 근거는 질문 코드 순서의 문답을, 기술 정확성은 원본 인용문을 보인다', async () => {
    const user = userEvent.setup();
    render(<SkillFitPanel {...panelA} />);
    await user.click(screen.getByRole('button', { name: '성장가능성 AI 스크립트 확인하기' }));
    const dialog = screen.getByRole('dialog', { name: '성장가능성 답변 근거' });
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((item) => item.firstChild?.textContent),
    ).toEqual(['실험 결과를 어떻게 반영했나요?', '그 뒤에는 무엇을 바꿨나요?']);
    expect(within(dialog).getAllByRole('blockquote')).toHaveLength(2);
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: '대처능력 AI 스크립트 확인하기' }));
    expect(
      within(screen.getByRole('dialog')).getByText('이 역량에 연결된 답변 근거가 없습니다.'),
    ).toBeVisible();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: '기술 정확성 AI 스크립트 확인하기' }));
    expect(within(screen.getByRole('dialog')).getByRole('blockquote')).toHaveTextContent(
      'ETag로 캐시를 재검증합니다.',
    );
  });

  it('스크립트를 불러오는 중이거나 실패하면 대화상자 안에서만 안내하고 다시 시도한다', async () => {
    const user = userEvent.setup();
    const retry = vi.fn();
    const { rerender } = render(
      <SkillFitPanel {...panelA} transcript={{ status: 'loading' }} onRetryTranscript={retry} />,
    );
    await user.click(screen.getByRole('button', { name: '성장가능성 AI 스크립트 확인하기' }));
    expect(within(screen.getByRole('dialog')).getByRole('status')).toHaveTextContent(
      '근거를 불러오고 있어요.',
    );
    rerender(
      <SkillFitPanel {...panelA} transcript={{ status: 'error' }} onRetryTranscript={retry} />,
    );
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('alert')).toHaveTextContent('근거를 불러오지 못했어요.');
    expect(screen.getByRole('article', { name: '성장가능성', hidden: true })).toHaveTextContent(
      '4/5점',
    );
    await user.click(within(dialog).getByRole('button', { name: '다시 시도' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('새 회차가 주어지면 이전에 연 대화상자와 답변 원문을 폐기한다', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<SkillFitPanel {...panelA} />);
    await user.click(screen.getByRole('button', { name: '성장가능성 AI 스크립트 확인하기' }));
    expect(screen.getByRole('dialog', { name: '성장가능성 답변 근거' })).toBeVisible();
    rerender(<SkillFitPanel {...panelB} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.queryByText('다음 배포에서 입력 단계를 바꾸고 효과를 다시 확인했습니다.'),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '성장가능성 AI 스크립트 확인하기' }));
    expect(screen.getByRole('blockquote')).toHaveTextContent('코드 리뷰에서 받은 피드백');
  });

  it('분석 누락과 원본의 미완료 상태를 구분한다', () => {
    const { rerender } = render(<SkillFitPanel {...panelA} skillFit={viewOf({}).skillFit} />);
    expect(screen.getByText('이 회차의 스킬핏 분석이 없습니다.')).toBeVisible();
    rerender(
      <SkillFitPanel
        {...panelA}
        report={{ ...reportAnalysisA, skill_analysis: { status: 'failed' } }}
      />,
    );
    expect(screen.getByText('스킬핏 분석을 완료하지 못했습니다.')).toBeVisible();
  });
});
