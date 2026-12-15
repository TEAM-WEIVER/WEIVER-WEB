import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { exampleDetail } from '../_storybook/fixtures';
import { ApplicationDocumentsSummary } from './application-documents-summary';

const meta = {
  title: 'Features/Documents/ApplicationDocumentsSummary',
  component: ApplicationDocumentsSummary,
  tags: ['autodocs'],
  args: { documents: exampleDetail.documents, onOpenDocument: fn() },
} satisfies Meta<typeof ApplicationDocumentsSummary>;
export default meta;
type Story = StoryObj<typeof meta>;
export const MixedStates: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: '포트폴리오 작성하기' }));
    await expect(args.onOpenDocument).toHaveBeenCalledWith('portfolio');
    await userEvent.click(canvas.getByRole('button', { name: '이력서 수정하기' }));
    await expect(args.onOpenDocument).toHaveBeenCalledWith('resume');
  },
};
export const Unconnected: Story = { args: { onOpenDocument: undefined } };
export const Empty: Story = { args: { documents: [] } };
export const UnknownCoverLetterStatus: Story = {
  args: {
    documents: [
      { kind: 'resume', status: 'complete', required: true },
      { kind: 'coverLetter', required: true },
      { kind: 'portfolio', status: 'notStarted', required: false },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const row = canvas.getByRole('button', { name: '자기소개서 작성하기' }).closest('li')!;
    for (const label of ['미작성', '작성 중', '작성 완료'])
      await expect(within(row).queryByText(label)).toBeNull();
    await expect(canvas.getByText('작성 완료')).toBeVisible();
  },
};
