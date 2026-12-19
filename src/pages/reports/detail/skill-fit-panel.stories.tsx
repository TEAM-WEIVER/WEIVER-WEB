import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { reportAnalysisA, reportAnalysisB } from '@/mocks/fixtures/report-analysis';

import { transcriptA, transcriptB, viewA, viewB, viewOf } from '../_storybook/report-views';
import { SkillFitPanel } from './skill-fit-panel';

const meta = {
  title: 'Reports/SkillFitPanel',
  component: SkillFitPanel,
  args: {
    interviewSessionId: 'session-a',
    skillFit: viewA.skillFit,
    report: reportAnalysisA,
    transcript: { status: 'ready', data: transcriptA },
    onRetryTranscript: fn(),
  },
  decorators: [
    (Story) => (
      <main className="mx-auto max-w-4xl p-4">
        <h1 className="sr-only">면접 역량 리포트</h1>
        <Story />
      </main>
    ),
  ],
} satisfies Meta<typeof SkillFitPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const FullyScored: Story = {
  args: {
    interviewSessionId: 'session-b',
    skillFit: viewB.skillFit,
    report: reportAnalysisB,
    transcript: { status: 'ready', data: transcriptB },
  },
};

export const Evidence: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('현재 프로필 기준')).toBeVisible();
    const trigger = canvas.getByRole('button', { name: '성장가능성 AI 스크립트 확인하기' });
    await userEvent.click(trigger);
    const dialog = within(canvasElement.ownerDocument.body).getByRole('dialog', {
      name: '성장가능성 답변 근거',
    });
    await expect(within(dialog).getAllByRole('blockquote')).toHaveLength(2);
    await expect(within(dialog).getByText('실험 결과를 어떻게 반영했나요?')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect(trigger).toHaveFocus();
  },
};

export const NoEvidence: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: '논리성 AI 스크립트 확인하기' }));
    const dialog = within(canvasElement.ownerDocument.body).getByRole('dialog', {
      name: '논리성 답변 근거',
    });
    await expect(within(dialog).getByText('이 역량에 연결된 답변 근거가 없습니다.')).toBeVisible();
    await userEvent.click(within(dialog).getByRole('button', { name: '닫기' }));
  },
};

export const TranscriptLoading: Story = {
  args: { transcript: { status: 'loading' } },
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: '성장가능성 AI 스크립트 확인하기' }),
    );
    const dialog = within(canvasElement.ownerDocument.body).getByRole('dialog');
    await expect(within(dialog).getByRole('status')).toHaveTextContent('근거를 불러오고 있어요.');
  },
};

export const TranscriptFailed: Story = {
  args: { transcript: { status: 'error' } },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: '성장가능성 AI 스크립트 확인하기' }),
    );
    const dialog = within(canvasElement.ownerDocument.body).getByRole('dialog');
    await expect(within(dialog).getByRole('alert')).toHaveTextContent('근거를 불러오지 못했어요.');
    await userEvent.click(within(dialog).getByRole('button', { name: '다시 시도' }));
    await expect(args.onRetryTranscript).toHaveBeenCalledOnce();
  },
};

export const Mobile: Story = { globals: { viewport: { value: 'mobile1', isRotated: false } } };
export const Empty: Story = { args: { skillFit: viewOf({}).skillFit } };
export const Incomplete: Story = {
  args: {
    report: { ...reportAnalysisA, skill_analysis: { status: 'partial', criteria_summary: {} } },
  },
};
