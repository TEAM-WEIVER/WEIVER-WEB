import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';

import { BackButton } from '@/components/common/back-button';
import type { EditorDocument } from '@/components/common/DocumentEditorLayout';
import { useApiResource } from '@/hooks/use-api-resource';
import { useJobPosting } from '@/hooks/use-job-posting';
import { createJobPosting, loadJobPostings } from '@/lib/job-posting-api';
import {
  PREPARATION_PATH,
  interviewPreparationPath,
  masterResumePath,
  postingDocumentPath,
  postingPath,
} from '@/lib/preparation-paths';
import { usePreparationStore } from '@/store/preparation-store';
import { toast } from '@/store/toast-store';

import { getPostingDocuments } from '@/lib/preparation-documents';
import { PostingLoadState } from './_components/posting-load-state';
import { CoverLetterEditor } from './cover-letter/cover-letter-editor';
import PreparationDetailPage, { type PostingDetailState } from './detail/page';
import PreparationListPage from './list/page';
import PreparationNewPage from './new/page';
import { PortfolioEditor } from './portfolio/portfolio-editor';
import { hasMasterResume } from './resume/_model/master-resume';
import { PostingResumeEditor } from './resume/posting-resume-editor';

const documentId = {
  resume: 'resume',
  coverLetter: 'cover-letter',
  portfolio: 'portfolio',
} as const;

function draftSaved() {
  toast.add({ type: 'success', title: '임시 저장했어요.' });
}

function usePostingDocuments(postingId: string) {
  const resumes = usePreparationStore((state) => state.resumes);
  const coverLetters = usePreparationStore((state) => state.coverLetters);
  const portfolios = usePreparationStore((state) => state.portfolios);
  return getPostingDocuments({ resumes, coverLetters, portfolios }, postingId);
}

function MissingPosting() {
  return (
    <main className="mx-auto max-w-[1440px] space-y-4 px-6 py-10">
      <h1 className="text-h2">공고를 찾을 수 없어요.</h1>
      <p className="text-body2 text-text-secondary">삭제되었거나 접근할 수 없는 공고예요.</p>
      <Link to={PREPARATION_PATH} className="underline">
        지원 공고 목록으로 돌아가기
      </Link>
    </main>
  );
}

export function PreparationListRoute() {
  const navigate = useNavigate();
  const { state, retry } = useApiResource(loadJobPostings);
  return (
    <PreparationListPage
      state={
        state.status === 'ready'
          ? { status: 'ready', postings: state.data }
          : { status: state.status }
      }
      onRetry={retry}
      onRegister={() => navigate(`${PREPARATION_PATH}/new`)}
      onSelectPosting={(id) => navigate(postingPath(id))}
    />
  );
}

export function PreparationNewRoute() {
  const navigate = useNavigate();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return (
    <PreparationNewPage
      onBack={() => navigate(PREPARATION_PATH)}
      onSubmit={async (values) => {
        const id = await createJobPosting(values);
        // 응답을 기다리는 동안 화면을 벗어났다면 이동시키지 않는다.
        if (mounted.current) navigate(postingPath(id));
      }}
    />
  );
}

export function PreparationDetailRoute() {
  const { postingId = '' } = useParams();
  const navigate = useNavigate();
  const list = useApiResource(loadJobPostings);
  const { state: posting, retry } = useJobPosting(postingId);
  const documents = usePostingDocuments(postingId);

  let detail: PostingDetailState;
  if (posting.status === 'notFound') detail = posting;
  else if (posting.status === 'error' || list.state.status === 'error')
    detail = { status: 'error' };
  else if (posting.status === 'loading' || list.state.status === 'loading')
    detail = { status: 'loading' };
  else
    detail = {
      status: 'ready',
      posting: posting.posting,
      documents,
      interviews: [],
      canStartInterview: true,
    };

  return (
    <PreparationDetailPage
      selectedId={postingId}
      postings={list.state.status === 'ready' ? list.state.data : undefined}
      detail={detail}
      onBack={() => navigate(PREPARATION_PATH)}
      onSelectPosting={(id) => navigate(postingPath(id))}
      onRetry={() => {
        if (posting.status === 'error') retry();
        if (list.state.status === 'error') list.retry();
      }}
      onOpenDocument={(id, kind) => navigate(postingDocumentPath(id, documentId[kind]))}
      onStartInterview={(id) => navigate(interviewPreparationPath(id))}
    />
  );
}

export function PreparationEditRoute() {
  const { postingId = '' } = useParams();
  return <Navigate to={postingPath(postingId)} replace />;
}

export { MasterResumeRoute } from './resume/master-resume-route';

export function PreparationDocumentRoute({ document }: { document: EditorDocument }) {
  const { postingId = '' } = useParams();
  const navigate = useNavigate();
  const { state: postingState, retry } = useJobPosting(postingId);
  const masterResume = usePreparationStore((state) => state.masterResume);
  const resume = usePreparationStore((state) => state.resumes[postingId]);
  const resumeSource = usePreparationStore((state) => state.resumeSources[postingId]);
  const coverLetter = usePreparationStore((state) => state.coverLetters[postingId]);
  const portfolio = usePreparationStore((state) => state.portfolios[postingId]);
  const documents = usePostingDocuments(postingId);
  const [error, setError] = useState('');
  // 서류 탭을 바꿔도 이 라우트는 유지되므로 이전 서류의 저장 실패 문구를 지운다.
  const editorKey = `${postingId}/${document}`;
  const [errorKey, setErrorKey] = useState(editorKey);
  if (errorKey !== editorKey) {
    setErrorKey(editorKey);
    setError('');
  }
  const statuses = Object.fromEntries(
    documents.map(({ kind, status }) => [documentId[kind], status]),
  );
  if (postingState.status === 'notFound') return <MissingPosting />;
  if (postingState.status !== 'ready')
    return <PostingLoadState status={postingState.status} onRetry={retry} />;
  const { posting } = postingState;
  if (document === 'resume' && !resume && !hasMasterResume(masterResume))
    return <Navigate to={masterResumePath(postingId)} replace />;

  const onDocumentChange = (next: EditorDocument) => navigate(postingDocumentPath(postingId, next));
  function save(action: () => void) {
    setError('');
    try {
      action();
      draftSaved();
    } catch {
      setError('임시 저장하지 못했어요. 다시 시도해주세요.');
    }
  }
  return (
    <>
      <div className="mx-auto max-w-[1440px] space-y-3 px-4 pt-6 sm:px-6 lg:px-15">
        <BackButton onClick={() => navigate(postingPath(postingId))}>공고 상세</BackButton>
        <p className="text-body2 text-text-secondary">
          {posting.companyName} · {posting.positionName}
        </p>
        {error ? (
          <p role="alert" className="text-error">
            {error}
          </p>
        ) : null}
      </div>
      {document === 'resume' ? (
        <PostingResumeEditor
          key={postingId}
          initialDraft={resume}
          masterResume={masterResume}
          source={resumeSource}
          statuses={statuses}
          onDocumentChange={onDocumentChange}
          onSave={(draft, options) => {
            const source = usePreparationStore.getState().saveResume(postingId, draft, options);
            draftSaved();
            return source;
          }}
        />
      ) : document === 'cover-letter' ? (
        <CoverLetterEditor
          key={postingId}
          initialQuestions={coverLetter?.questions}
          statuses={statuses}
          onDocumentChange={onDocumentChange}
          onSaveDraft={(draft) =>
            save(() => usePreparationStore.getState().saveCoverLetter(postingId, draft))
          }
        />
      ) : (
        <PortfolioEditor
          key={postingId}
          initialItems={portfolio?.items}
          initialEditingItem={portfolio?.editingItem}
          statuses={statuses}
          onDocumentChange={onDocumentChange}
          onSaveDraft={(draft) =>
            save(() => usePreparationStore.getState().savePortfolio(postingId, draft))
          }
        />
      )}
    </>
  );
}
