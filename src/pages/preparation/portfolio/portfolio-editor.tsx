import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';

import {
  DocumentEditorLayout,
  type DocumentEditorLayoutProps,
} from '@/components/common/DocumentEditorLayout';
import { SectionHeading } from '@/components/common/section-heading';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  toPortfolioDocumentStatus,
  toPortfolioErrorMessage,
  type PortfolioDraft,
  type SavedPortfolio,
} from '@/lib/portfolio-api';

import { DocumentItemActions } from '../_components/document-item-actions';
import { PortfolioItemForm } from './portfolio-item-form';
import { fileTitle } from './portfolio-file';

type PortfolioEditorProps = Pick<DocumentEditorLayoutProps, 'onDocumentChange' | 'statuses'> & {
  /** 서버에 등록된 포트폴리오. 없으면 `null`이다. */
  portfolio: SavedPortfolio | null;
  /** 반영까지 끝나면 resolve하고 실패하면 reject한다. 에디터는 실패 시 입력을 유지한다. */
  onSave: (draft: PortfolioDraft) => Promise<void>;
  onDelete: () => Promise<void>;
};

type FormValues = { title: string; file: File | null };

const EMPTY_FORM: FormValues = { title: '', file: null };
const fileSizeFormatter = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1 });

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes}B`;

  const megabytes = bytes / (1024 * 1024);
  return megabytes >= 0.1
    ? `${fileSizeFormatter.format(megabytes)}MB`
    : `${fileSizeFormatter.format(bytes / 1024)}KB`;
}

/** 공고당 포트폴리오 1개. 표시는 서버 값을 쓰고, 에디터는 폼 상태만 가진다. */
export function PortfolioEditor({
  portfolio,
  onSave,
  onDelete,
  onDocumentChange,
  statuses,
}: PortfolioEditorProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState<FormValues>(EMPTY_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const status = toPortfolioDocumentStatus(portfolio);
  // 미등록이면 등록 폼을 항상 보이고, 등록돼 있으면 수정 중에만 카드 대신 폼을 보인다.
  const showForm = !portfolio || isEditing;

  async function run(action: () => Promise<void>, kind: 'save' | 'delete') {
    if (busy.current) return;
    busy.current = true;
    setIsSaving(true);
    setError('');
    try {
      await action();
      if (!mounted.current) return;
      setIsEditing(false);
      setForm(EMPTY_FORM);
    } catch (failure) {
      if (mounted.current) setError(toPortfolioErrorMessage(failure, kind));
    } finally {
      busy.current = false;
      if (mounted.current) setIsSaving(false);
    }
  }

  function handleSave() {
    const title = form.title.trim();
    const draft: PortfolioDraft | null = portfolio
      ? { mode: 'update', title, ...(form.file ? { file: form.file } : {}) }
      : form.file
        ? { mode: 'create', title, file: form.file }
        : null;
    if (draft) void run(() => onSave(draft), 'save');
  }

  return (
    <DocumentEditorLayout
      activeDocument="portfolio"
      progress={portfolio ? 100 : 0}
      statuses={{ ...statuses, portfolio: status }}
      onDocumentChange={onDocumentChange}
      isSaving={isSaving}
      hideSaveButton
    >
      <div className="space-y-6">
        <div className="border-border-light border-b pb-4">
          <SectionHeading
            as="h1"
            title="포트폴리오"
            description="PDF 파일로 포트폴리오를 등록하고 관리할 수 있어요."
          />
        </div>

        {error ? (
          <p role="alert" className="text-body2 text-error">
            {error}
          </p>
        ) : null}

        {portfolio && !isEditing ? (
          <ul className="space-y-4" aria-label="등록한 포트폴리오">
            <li className="border-border-light bg-card flex flex-wrap items-start justify-between gap-x-6 gap-y-2 rounded-xl border p-5">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Badge
                    variant="outline"
                    className="border-border-light bg-bg-secondary text-text-tertiary rounded-sm text-xs/4 font-normal tracking-[-0.02em]"
                  >
                    PDF 파일
                  </Badge>
                  <h2 className="text-h4 text-text-primary wrap-anywhere">{portfolio.title}</h2>
                </div>
                <p className="text-body3 text-text-tertiary wrap-anywhere">
                  {portfolio.fileName} · {formatFileSize(portfolio.fileSize)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  asChild
                  variant="ghost"
                  className="text-body3 text-text-tertiary h-8 px-2"
                  disabled={isSaving}
                >
                  <a
                    href={portfolio.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${portfolio.title} 다운로드`}
                  >
                    <Download aria-hidden="true" />
                    다운로드
                  </a>
                </Button>
                <span aria-hidden="true" className="bg-border-default h-3 w-px" />
                <DocumentItemActions
                  itemTitle={portfolio.title}
                  editDisabled={isSaving}
                  deleteDisabled={isSaving}
                  onEdit={() => {
                    setError('');
                    setForm({ title: portfolio.title, file: null });
                    setIsEditing(true);
                  }}
                  onDelete={() => void run(onDelete, 'delete')}
                />
              </div>
            </li>
          </ul>
        ) : null}

        {!portfolio ? (
          <p className="text-body2 border-border-light bg-card text-text-tertiary rounded-xl border p-6">
            등록한 포트폴리오가 없어요.
          </p>
        ) : null}

        {showForm ? (
          <PortfolioItemForm
            key={portfolio ? 'update' : 'create'}
            title={form.title}
            file={form.file}
            currentFileName={isEditing ? portfolio?.fileName : undefined}
            isEditing={Boolean(portfolio)}
            disabled={isSaving}
            onTitleChange={(title) => setForm((current) => ({ ...current, title }))}
            onFileChange={(file) =>
              setForm((current) => ({
                file,
                title: current.title.trim() ? current.title : fileTitle(file),
              }))
            }
            onSave={handleSave}
            onCancel={
              portfolio
                ? () => {
                    setError('');
                    setIsEditing(false);
                    setForm(EMPTY_FORM);
                  }
                : undefined
            }
          />
        ) : null}
      </div>
    </DocumentEditorLayout>
  );
}
