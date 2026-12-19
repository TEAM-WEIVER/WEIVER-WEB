import { useState, type ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, fn, userEvent, waitFor, within } from 'storybook/test';

import { ApiError } from '@/lib/api-client';
import type { PortfolioDraft, SavedPortfolio } from '@/lib/portfolio-api';

import { withPreparationHeader } from '../../../../.storybook/decorators/preparation-header';

import { PortfolioEditor } from './portfolio-editor';

const examplePdf = new File(['%PDF-1.7'], '서비스 기획.pdf', { type: 'application/pdf' });
const replacementPdf = new File(['%PDF-1.7'], 'portfolio-updated.pdf', { type: 'application/pdf' });
const savedPortfolio: SavedPortfolio = {
  portfolioPublicId: 'portfolio-1',
  title: '서비스 기획 및 UX 리서치 포트폴리오',
  fileName: 'portfolio.pdf',
  fileType: 'application/pdf',
  fileSize: 2.5 * 1024 * 1024,
  downloadUrl: 'https://example.com/portfolio.pdf',
};

/** 서버처럼 저장 결과를 `portfolio`로 다시 내려주는 래퍼 */
function ControlledEditor(props: ComponentProps<typeof PortfolioEditor>) {
  const [portfolio, setPortfolio] = useState(props.portfolio);
  return (
    <PortfolioEditor
      {...props}
      portfolio={portfolio}
      onSave={async (draft: PortfolioDraft) => {
        await props.onSave(draft);
        setPortfolio((current) => ({
          ...savedPortfolio,
          ...current,
          title: draft.title,
          ...(draft.file ? { fileName: draft.file.name, fileSize: draft.file.size } : {}),
        }));
      }}
      onDelete={async () => {
        await props.onDelete();
        setPortfolio(null);
      }}
    />
  );
}

const meta = {
  title: 'Pages/Documents/Portfolio',
  component: PortfolioEditor,
  parameters: { layout: 'fullscreen' },
  decorators: [withPreparationHeader],
  render: (args) => <ControlledEditor {...args} />,
  args: {
    portfolio: null,
    onSave: fn(async () => {}),
    onDelete: fn(async () => {}),
    onDocumentChange: fn(),
  },
} satisfies Meta<typeof PortfolioEditor>;

export default meta;

type Story = StoryObj<typeof meta>;

function dropFile(target: HTMLElement, file: File) {
  const dataTransfer = new DataTransfer();
  dataTransfer.items.add(file);
  return fireEvent(
    target,
    new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }),
  );
}

export const Registered: Story = {
  name: '등록됨',
  args: { portfolio: savedPortfolio },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: savedPortfolio.title })).toBeVisible();
    await expect(canvas.getByText('portfolio.pdf · 2.5MB')).toBeVisible();
    const download = canvas.getByRole('link', { name: `${savedPortfolio.title} 다운로드` });
    await expect(download).toHaveAttribute('href', savedPortfolio.downloadUrl);
    await expect(download).toHaveAttribute('target', '_blank');
    await expect(canvas.getByRole('progressbar')).toHaveAttribute('value', '100');
    await expect(canvas.queryByRole('form')).toBeNull();
    await expect(canvas.queryByRole('button', { name: '임시 저장' })).toBeNull();
  },
};

export const Empty: Story = {
  name: '미등록',
  play: async ({ canvas }) => {
    await expect(canvas.getByText('등록한 포트폴리오가 없어요.')).toBeVisible();
    await expect(canvas.getByRole('form', { name: '포트폴리오 등록' })).toBeVisible();
    await expect(canvas.queryByRole('button', { name: '취소' })).toBeNull();
    const documents = within(canvas.getByRole('navigation', { name: '작성 필요 서류' }));
    await expect(documents.getByText('포트폴리오')).toHaveAttribute('aria-current', 'page');
    await expect(canvas.getByRole('progressbar')).toHaveAttribute('value', '0');
    await expect(canvas.queryByRole('button', { name: '임시 저장' })).toBeNull();
  },
};

export const Create: Story = {
  name: '등록',
  play: async ({ canvas, args }) => {
    const titleInput = canvas.getByRole('textbox', { name: '포트폴리오 제목' });
    await userEvent.upload(canvas.getByLabelText('포트폴리오 PDF 파일'), examplePdf);
    // 제목이 비어 있으면 확장자를 뺀 파일명으로 채운다.
    await expect(titleInput).toHaveValue('서비스 기획');
    await expect(canvas.getByRole('button', { name: '파일 변경' })).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: '저장' }));

    await expect(args.onSave).toHaveBeenCalledWith({
      mode: 'create',
      title: '서비스 기획',
      file: examplePdf,
    });
    const items = within(await canvas.findByRole('list', { name: '등록한 포트폴리오' }));
    await expect(items.getByRole('heading', { name: '서비스 기획' })).toBeVisible();
    await expect(canvas.queryByRole('form')).toBeNull();
    await expect(canvas.getByRole('progressbar')).toHaveAttribute('value', '100');
  },
};

export const Validation: Story = {
  name: '입력 검증',
  play: async ({ canvas, args }) => {
    const dropZone = canvas.getByRole('group', { name: 'PDF 파일 첨부' });
    await userEvent.click(canvas.getByRole('button', { name: '저장' }));
    await expect(canvas.getByRole('alert')).toHaveTextContent('PDF 파일을 선택해주세요.');

    await dropFile(dropZone, new File(['example'], 'portfolio.txt', { type: 'text/plain' }));
    await expect(canvas.getByRole('alert')).toHaveTextContent('PDF 파일을 선택해주세요.');

    const large = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'large.pdf', {
      type: 'application/pdf',
    });
    await dropFile(dropZone, large);
    await expect(canvas.getByRole('alert')).toHaveTextContent(
      '10MB 이하의 PDF 파일을 선택해주세요.',
    );

    await dropFile(dropZone, examplePdf);
    await expect(canvas.queryByRole('alert')).toBeNull();
    const titleInput = canvas.getByRole('textbox', { name: '포트폴리오 제목' });
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, '   ');
    await userEvent.click(canvas.getByRole('button', { name: '저장' }));
    await expect(canvas.getByRole('alert')).toHaveTextContent('제목을 입력해주세요.');
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

export const Editing: Story = {
  name: '수정',
  args: { portfolio: savedPortfolio },
  play: async ({ canvas, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: `${savedPortfolio.title} 수정` }));
    // 수정 중에는 카드 대신 폼을 보여 삭제할 수 없다.
    await expect(canvas.queryByRole('button', { name: `${savedPortfolio.title} 삭제` })).toBeNull();
    const form = within(canvas.getByRole('form', { name: '포트폴리오 수정' }));
    const titleInput = form.getByRole('textbox', { name: '포트폴리오 제목' });
    await expect(titleInput).toHaveValue(savedPortfolio.title);
    await expect(form.getByText('portfolio.pdf', { exact: true })).toBeVisible();

    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, '제목만 수정');
    await userEvent.click(form.getByRole('button', { name: '저장' }));
    await expect(args.onSave).toHaveBeenLastCalledWith({ mode: 'update', title: '제목만 수정' });
    await expect(await canvas.findByRole('heading', { name: '제목만 수정' })).toBeVisible();

    await userEvent.click(canvas.getByRole('button', { name: '제목만 수정 수정' }));
    await dropFile(canvas.getByRole('group', { name: 'PDF 파일 첨부' }), replacementPdf);
    await userEvent.click(canvas.getByRole('button', { name: '저장' }));
    await expect(args.onSave).toHaveBeenLastCalledWith({
      mode: 'update',
      title: '제목만 수정',
      file: replacementPdf,
    });

    await userEvent.click(await canvas.findByRole('button', { name: '제목만 수정 수정' }));
    await userEvent.click(canvas.getByRole('button', { name: '취소' }));
    await expect(canvas.queryByRole('form')).toBeNull();
  },
};

export const SaveFailed: Story = {
  name: '저장 실패',
  args: {
    portfolio: savedPortfolio,
    onSave: fn(async () => {
      throw new ApiError('locked', 409, 'PORTFOLIO_FILE_LOCKED');
    }),
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: `${savedPortfolio.title} 수정` }));
    const titleInput = canvas.getByRole('textbox', { name: '포트폴리오 제목' });
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, '실패해도 남는 제목');
    await userEvent.click(canvas.getByRole('button', { name: '저장' }));
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      '포트폴리오를 분석하고 있어 파일을 바꿀 수 없어요. 잠시 후 다시 시도해주세요.',
    );
    await expect(titleInput).toHaveValue('실패해도 남는 제목');
    await expect(canvas.getByRole('button', { name: '저장' })).toBeEnabled();
  },
};

export const Saving: Story = {
  name: '요청 중 잠금',
  args: { onSave: fn(() => new Promise<void>(() => {})) },
  play: async ({ canvas }) => {
    await userEvent.upload(canvas.getByLabelText('포트폴리오 PDF 파일'), examplePdf);
    await userEvent.click(canvas.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(canvas.getByRole('button', { name: '저장' })).toBeDisabled());
    await expect(canvas.getByRole('textbox', { name: '포트폴리오 제목' })).toBeDisabled();
    await expect(canvas.getByRole('button', { name: '파일 변경' })).toBeDisabled();
    const documents = within(canvas.getByRole('navigation', { name: '작성 필요 서류' }));
    await expect(documents.getByRole('button', { name: /이력서/ })).toBeDisabled();
  },
};

export const Delete: Story = {
  name: '삭제',
  args: { portfolio: savedPortfolio },
  play: async ({ canvas, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: `${savedPortfolio.title} 삭제` }));
    await expect(args.onDelete).toHaveBeenCalledOnce();
    await expect(await canvas.findByText('등록한 포트폴리오가 없어요.')).toBeVisible();
    await expect(canvas.getByRole('form', { name: '포트폴리오 등록' })).toBeVisible();
    await expect(canvas.getByRole('progressbar')).toHaveAttribute('value', '0');
  },
};

export const DeleteFailed: Story = {
  name: '삭제 실패',
  args: {
    portfolio: savedPortfolio,
    onDelete: fn(async () => {
      throw new ApiError('failed', 500);
    }),
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: `${savedPortfolio.title} 삭제` }));
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      '삭제하지 못했어요. 다시 시도해주세요.',
    );
    await expect(canvas.getByRole('heading', { name: savedPortfolio.title })).toBeVisible();
  },
};
