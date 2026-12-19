import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import { viewA, viewB, viewOf } from '../_storybook/report-views';
import { CultureFitPanel } from './culture-fit-panel';

const meta = {
  title: 'Reports/CultureFitPanel',
  component: CultureFitPanel,
  args: { interviewSessionId: 'session-a', cultureFit: viewA.cultureFit },
  decorators: [
    (Story) => (
      <main className="mx-auto max-w-4xl p-4">
        <Story />
      </main>
    ),
  ],
} satisfies Meta<typeof CultureFitPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const MissingValues: Story = {
  args: { interviewSessionId: 'session-b', cultureFit: viewB.cultureFit },
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};

export const EmptyAnalysis: Story = {
  args: { cultureFit: viewOf({}).cultureFit },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('status')).toHaveTextContent(
      '이 회차의 컬처핏 분석이 없습니다.',
    );
  },
};

export const AxisEvidence: Story = {
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole('button', {
      name: '안정·질서 AI 스크립트 확인하기',
    });
    await userEvent.click(trigger);
    const dialog = within(canvasElement.ownerDocument.body).getByRole('dialog', {
      name: '안정·질서 답변 근거',
    });
    await expect(
      within(dialog).getByText('이 축에 연결된 답변 근거와 해설이 제공되지 않았습니다.'),
    ).toBeVisible();
    await userEvent.click(within(dialog).getByRole('button', { name: '닫기' }));
    await expect(trigger).toHaveFocus();
  },
};
