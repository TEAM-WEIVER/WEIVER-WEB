import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';

import {
  DocumentEditorLayout,
  type DocumentEditorLayoutProps,
} from '@/components/common/DocumentEditorLayout';
import { SectionHeading } from '@/components/common/section-heading';
import { Button } from '@/components/ui/button';
import { calculateDocumentProgress, type DocumentProgressSection } from '@/lib/document-progress';

import { QuestionCard } from './_components/question-card';
import { QuestionForm } from './_components/question-form';
import {
  isQuestionComplete,
  validateCoverLetter,
  type CoverLetterDraft,
  type CoverLetterQuestion,
} from './_model/cover-letter';

const SAVE_FAILED_MESSAGE = '저장하지 못했어요. 다시 시도해주세요.';

type CoverLetterEditorProps = Pick<DocumentEditorLayoutProps, 'onDocumentChange' | 'statuses'> & {
  initialQuestions?: CoverLetterQuestion[];
  progressSections?: readonly DocumentProgressSection<CoverLetterDraft>[];
  /** 실패하면 reject한다. 에디터가 입력과 편집 폼을 유지하고 실패 문구를 보인다. */
  onSave: (draft: CoverLetterDraft) => Promise<void>;
};

export function CoverLetterEditor({
  initialQuestions = [],
  progressSections,
  onSave,
  onDocumentChange,
  statuses,
}: CoverLetterEditorProps) {
  const [questions, setQuestions] = useState(initialQuestions);
  const [editing, setEditing] = useState<CoverLetterQuestion | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const newQuestion = editing && !questions.some(({ id }) => id === editing.id) ? editing : null;
  const totalQuestions = questions.length + (newQuestion ? 1 : 0);
  const sections =
    progressSections ??
    [...questions, ...(newQuestion ? [newQuestion] : [])].map(({ id }) => ({
      id,
      isComplete: (saved: CoverLetterDraft) =>
        saved.questions.some((entry) => entry.id === id && isQuestionComplete(entry)),
    }));
  const progress = calculateDocumentProgress({ questions }, sections);

  function handleSaveQuestion(entry: CoverLetterQuestion) {
    setQuestions((current) =>
      newQuestion
        ? [...current, entry]
        : current.map((item) => (item.id === entry.id ? entry : item)),
    );
    setEditing(null);
  }

  async function handleSave() {
    if (saving.current) return;
    // 열린 편집 폼의 최신 값까지 포함한다. 모두 빈 새 폼도 검증 대상이다.
    const currentQuestions = questions.map((entry) => ({
      ...(editing?.id === entry.id ? editing : entry),
    }));
    if (newQuestion) currentQuestions.push({ ...newQuestion });
    const draft = { questions: currentQuestions };

    const invalid = validateCoverLetter(draft);
    setError(invalid);
    if (invalid) return;

    saving.current = true;
    setIsSaving(true);
    try {
      await onSave(draft);
      if (!mounted.current) return;
      setQuestions(currentQuestions);
      setEditing(null);
    } catch {
      if (mounted.current) setError(SAVE_FAILED_MESSAGE);
    } finally {
      saving.current = false;
      if (mounted.current) setIsSaving(false);
    }
  }

  const form = editing ? (
    <QuestionForm
      entry={editing}
      disabled={isSaving}
      onChange={setEditing}
      onCancel={() => setEditing(null)}
      onSave={handleSaveQuestion}
    />
  ) : null;

  return (
    <DocumentEditorLayout
      activeDocument="cover-letter"
      progress={progress.percentage}
      statuses={{ ...statuses, 'cover-letter': progress.status }}
      onDocumentChange={onDocumentChange}
      isSaving={isSaving}
      saveLabel="저장"
      onSaveDraft={() => void handleSave()}
    >
      <div className="border-border-light flex flex-wrap items-start justify-between gap-4 border-b pb-4">
        <SectionHeading
          as="h1"
          title="자기소개서"
          description="지원 직무에 부합하는 역량과 강점을 솔직하고 구체적으로 기술해주세요."
        />
        <Button
          type="button"
          variant="outline"
          className="h-10"
          disabled={editing !== null || isSaving}
          onClick={() => setEditing({ id: crypto.randomUUID(), question: '', answer: '' })}
        >
          <Plus aria-hidden="true" />
          문항 추가
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-body2 text-error mt-4">
          {error}
        </p>
      ) : null}
      <div className="mt-6 space-y-6">
        {questions.map((entry) => (
          <div key={entry.id}>
            {editing?.id === entry.id ? (
              form
            ) : (
              <QuestionCard
                entry={entry}
                editDisabled={editing !== null || isSaving}
                deleteDisabled={isSaving}
                onEdit={() => setEditing(entry)}
                onDelete={() =>
                  setQuestions((current) => current.filter((item) => item.id !== entry.id))
                }
              />
            )}
          </div>
        ))}
        {newQuestion ? form : null}
        {totalQuestions === 0 ? (
          <p className="text-body2 border-border-light bg-card text-text-tertiary rounded-xl border px-6 py-12 text-center">
            등록된 문항이 없습니다.
          </p>
        ) : null}
      </div>
    </DocumentEditorLayout>
  );
}
