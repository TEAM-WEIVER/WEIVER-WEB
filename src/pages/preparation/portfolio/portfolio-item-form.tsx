import { useId, useRef, useState, type DragEvent } from 'react';
import { CloudUpload, FileText, FolderOpen } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';

import { isPortfolioPdf, MAX_PDF_SIZE, MAX_TITLE_LENGTH } from './portfolio-file';

type PortfolioItemFormProps = {
  title: string;
  /** 새로 고른 파일. 수정 모드에서 고르지 않았으면 `null`이다. */
  file: File | null;
  /** 수정 모드에서 서버에 등록된 현재 파일명 */
  currentFileName?: string;
  isEditing: boolean;
  /** 요청 중에는 입력·파일 변경·취소·저장을 막는다. */
  disabled?: boolean;
  onTitleChange: (title: string) => void;
  onFileChange: (file: File) => void;
  /** 검증을 통과했을 때만 호출한다. */
  onSave: () => void;
  /** 생략하면 `취소` 버튼을 숨긴다(미등록 상태의 등록 폼). */
  onCancel?: () => void;
};

const PDF_FILE_TYPES = '.pdf,application/pdf';
const PDF_REQUIRED_MESSAGE = 'PDF 파일을 선택해주세요.';

export function PortfolioItemForm({
  title,
  file,
  currentFileName,
  isEditing,
  disabled = false,
  onTitleChange,
  onFileChange,
  onSave,
  onCancel,
}: PortfolioItemFormProps) {
  const id = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState('');
  const fileName = file?.name ?? currentFileName;

  function selectFiles(files: FileList) {
    if (disabled || !files.length) return;

    const selectedFile = files[0];
    if (files.length > 1) {
      setError('PDF 파일 하나만 첨부할 수 있어요.');
    } else if (!isPortfolioPdf(selectedFile)) {
      setError(PDF_REQUIRED_MESSAGE);
    } else if (selectedFile.size > MAX_PDF_SIZE) {
      setError('10MB 이하의 PDF 파일을 선택해주세요.');
    } else {
      setError('');
      onFileChange(selectedFile);
    }
  }

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    if (disabled || !event.dataTransfer.types.includes('Files')) return;

    event.preventDefault();
    dragDepth.current += 1;
    setIsDragging(true);
  }

  function handleDragLeave() {
    dragDepth.current = Math.max(0, dragDepth.current - 1);

    if (dragDepth.current === 0) {
      setIsDragging(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    selectFiles(event.dataTransfer.files);
  }

  return (
    <form
      aria-labelledby={`${id}-heading`}
      className="border-border-default bg-card space-y-5 rounded-xl border p-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (disabled) return;

        if (!isEditing && !file) {
          setError(PDF_REQUIRED_MESSAGE);
        } else if (!title.trim()) {
          setError('제목을 입력해주세요.');
        } else {
          setError('');
          onSave();
        }
      }}
    >
      <h2
        id={`${id}-heading`}
        className="text-body2 border-border-light text-text-primary border-b pb-4"
      >
        {isEditing ? '포트폴리오 수정' : '포트폴리오 등록'}
      </h2>

      <FormField id={`${id}-title`} label={<span className="text-body2">포트폴리오 제목</span>}>
        {(field) => (
          <Input
            {...field}
            value={title}
            variant="default"
            className="h-10 px-3 py-2"
            maxLength={MAX_TITLE_LENGTH}
            placeholder="제목을 입력해주세요. 비워 두면 선택한 파일명으로 채워져요."
            disabled={disabled}
            onChange={(event) => onTitleChange(event.target.value)}
          />
        )}
      </FormField>

      <div
        role="group"
        aria-label="PDF 파일 첨부"
        data-dragging={isDragging ? 'true' : undefined}
        className="border-border-default bg-bg-secondary data-[dragging=true]:border-primary data-[dragging=true]:bg-primary-100 flex min-h-52 min-w-0 flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-4 py-6 text-center"
        onDragEnter={handleDragEnter}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <div className="bg-bg-tertiary text-primary flex size-10 items-center justify-center rounded-full">
          {fileName ? (
            <FileText aria-hidden="true" size={20} />
          ) : (
            <CloudUpload aria-hidden="true" size={20} />
          )}
        </div>
        <div className="w-full min-w-0 space-y-1">
          <p aria-live="polite" className="text-body2 text-text-primary wrap-anywhere">
            {fileName ?? '파일을 드래그하거나 선택하여 첨부해주세요.'}
          </p>
          <p id={`${id}-file-help`} className="text-body3 text-text-tertiary">
            PDF 파일을 첨부할 수 있어요. (최대 10MB)
          </p>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept={PDF_FILE_TYPES}
          aria-label="포트폴리오 PDF 파일"
          hidden
          disabled={disabled}
          onChange={(event) => {
            if (event.currentTarget.files) selectFiles(event.currentTarget.files);
            event.currentTarget.value = '';
          }}
        />
        <Button
          type="button"
          variant="outline"
          className="bg-card h-8 shadow-none"
          aria-describedby={`${id}-file-help`}
          disabled={disabled}
          onClick={() => fileInputRef.current?.click()}
        >
          <FolderOpen aria-hidden="true" />
          {fileName ? '파일 변경' : '파일 선택'}
        </Button>
      </div>
      {error ? (
        <p className="text-body3 text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end gap-2 pt-4">
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            className="bg-card h-9 shadow-none"
            disabled={disabled}
            onClick={onCancel}
          >
            취소
          </Button>
        ) : null}
        <Button type="submit" className="h-9" disabled={disabled}>
          저장
        </Button>
      </div>
    </form>
  );
}
