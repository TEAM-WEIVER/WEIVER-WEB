import { useEffect, useRef } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';

import { BackButton } from '@/components/common/back-button';
import type { EditorDocument } from '@/components/common/DocumentEditorLayout';
import { useApiResource } from '@/hooks/use-api-resource';
import { useCoverLetter, type CoverLetterState } from '@/hooks/use-cover-letter';
import { useJobPosting } from '@/hooks/use-job-posting';
import { usePortfolio, type PortfolioState } from '@/hooks/use-portfolio';
import { toCoverLetterDocumentStatus } from '@/lib/cover-letter-api';
import { createJobPosting, loadJobPostings, updateJobPosting } from '@/lib/job-posting-api';
import { toPortfolioDocumentStatus, toPortfolioErrorMessage } from '@/lib/portfolio-api';
import {
  PREPARATION_PATH,
  interviewPreparationPath,
  masterResumePath,
  postingDocumentPath,
  postingEditPath,
  postingPath,
} from '@/lib/preparation-paths';
import { requestWithDeadline } from '@/lib/request-with-deadline';
import { usePreparationStore } from '@/store/preparation-store';
import { toast } from '@/store/toast-store';

import { getPostingDocuments } from '@/lib/preparation-documents';
import { PostingLoadState } from './_components/posting-load-state';
import { CoverLetterEditor } from './cover-letter/cover-letter-editor';
import PreparationDetailPage, { type PostingDetailState } from './detail/page';
import PreparationEditPage from './edit/page';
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

function portfolioSaved() {
  toast.add({ type: 'success', title: '저장했어요.' });
}

function coverLetterSaved() {
  toast.add({ type: 'success', title: '저장했어요.' });
}

function coverLetterSaveFailed() {
  toast.add({ type: 'error', title: '저장하지 못했어요. 다시 시도해주세요.' });
}

/** 자기소개서·포트폴리오 상태는 서버 조회가 끝났을 때만 쓴다. 조회 중·실패면 상태 배지를 숨긴다. */
function usePostingDocuments(
  postingId: string,
  coverLetter: CoverLetterState,
  portfolio: PortfolioState,
) {
  const resumes = usePreparationStore((state) => state.resumes);
  return getPostingDocuments(
    { resumes },
    postingId,
    coverLetter.status === 'ready'
      ? toCoverLetterDocumentStatus(coverLetter.coverLetter.status)
      : undefined,
    portfolio.status === 'ready' ? toPortfolioDocumentStatus(portfolio.portfolio) : undefined,
  );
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
  const { state: coverLetter } = useCoverLetter(postingId);
  const { state: portfolio } = usePortfolio(postingId);
  const documents = usePostingDocuments(postingId, coverLetter, portfolio);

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
      onEdit={(id) => navigate(postingEditPath(id))}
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
  const navigate = useNavigate();
  const { state, retry } = useJobPosting(postingId);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  if (state.status === 'notFound') return <MissingPosting />;
  if (state.status !== 'ready') return <PostingLoadState status={state.status} onRetry={retry} />;
  const { posting } = state;
  return (
    <PreparationEditPage
      key={posting.id}
      posting={posting}
      onBack={() => navigate(postingPath(posting.id))}
      onSubmit={async (values) => {
        const path = window.location.pathname;
        await requestWithDeadline(
          (signal) => updateJobPosting(posting.id, posting, values, signal),
          new AbortController(),
        );
        // 응답을 기다리는 동안 화면을 벗어났다면 이동시키지 않는다.
        if (mounted.current && window.location.pathname === path) navigate(postingPath(posting.id));
      }}
    />
  );
}

export { MasterResumeRoute } from './resume/master-resume-route';

export function PreparationDocumentRoute({ document }: { document: EditorDocument }) {
  const { postingId = '' } = useParams();
  const navigate = useNavigate();
  const { state: postingState, retry } = useJobPosting(postingId);
  const masterResume = usePreparationStore((state) => state.masterResume);
  const resume = usePreparationStore((state) => state.resumes[postingId]);
  const resumeSource = usePreparationStore((state) => state.resumeSources[postingId]);
  const {
    state: coverLetter,
    retry: retryCoverLetter,
    save: saveCoverLetter,
  } = useCoverLetter(postingId);
  const {
    state: portfolio,
    retry: retryPortfolio,
    save: savePortfolio,
    remove: removePortfolio,
  } = usePortfolio(postingId);
  const documents = usePostingDocuments(postingId, coverLetter, portfolio);
  const editorKey = `${postingId}/${document}`;
  // 저장 응답 전에 편집기를 벗어났는지 확인한다. 벗어났으면 에디터 대신 토스트로 실패를 알린다.
  const activeEditor = useRef<string | null>(editorKey);
  useEffect(() => {
    activeEditor.current = editorKey;
    return () => {
      activeEditor.current = null;
    };
  }, [editorKey]);
  const statuses = Object.fromEntries(
    documents.map(({ kind, status }) => [documentId[kind], status ?? null]),
  );
  if (postingState.status === 'notFound') return <MissingPosting />;
  // 조회에 성공하기 전에는 자기소개서 편집기를 보이지 않는다(빈 문항으로 덮어쓰기 방지).
  if (document === 'cover-letter' && coverLetter.status === 'notFound') return <MissingPosting />;
  if (document === 'portfolio' && portfolio.status === 'notFound') return <MissingPosting />;
  if (postingState.status !== 'ready')
    return <PostingLoadState status={postingState.status} onRetry={retry} />;
  const { posting } = postingState;
  if (document === 'resume' && !resume && !hasMasterResume(masterResume))
    return <Navigate to={masterResumePath(postingId)} replace />;

  const onDocumentChange = (next: EditorDocument) => navigate(postingDocumentPath(postingId, next));
  /**
   * 포트폴리오 요청 중 화면을 벗어난 뒤 실패하면 토스트로 알린다.
   * React Router는 주소를 먼저 바꾸고 화면은 transition으로 늦게 바꿀 수 있어 주소도 함께 본다.
   */
  async function runPortfolioRequest(request: () => Promise<void>, action: 'save' | 'delete') {
    const key = editorKey;
    const pathname = window.location.pathname;
    try {
      await request();
    } catch (requestError) {
      if (activeEditor.current !== key || window.location.pathname !== pathname)
        toast.add({ type: 'error', title: toPortfolioErrorMessage(requestError, action) });
      throw requestError;
    }
  }
  return (
    <>
      <div className="mx-auto max-w-[1440px] space-y-3 px-4 pt-6 sm:px-6 lg:px-15">
        <BackButton onClick={() => navigate(postingPath(postingId))}>공고 상세</BackButton>
        <p className="text-body2 text-text-secondary">
          {posting.companyName} · {posting.positionName}
        </p>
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
        coverLetter.status === 'ready' ? (
          <CoverLetterEditor
            key={postingId}
            initialQuestions={coverLetter.coverLetter.questions}
            statuses={statuses}
            onDocumentChange={onDocumentChange}
            onSave={async (draft) => {
              const key = editorKey;
              const path = window.location.pathname;
              try {
                await saveCoverLetter(draft);
              } catch (saveError) {
                // 라우터는 주소를 먼저 바꾸고 화면은 나중에 바꿀 수 있다. 주소가 바뀌었으면
                // 편집기가 곧 사라지므로 에디터 안 문구 대신 토스트로 알린다.
                const left = activeEditor.current !== key || window.location.pathname !== path;
                if (left) coverLetterSaveFailed();
                throw saveError;
              }
              coverLetterSaved();
            }}
          />
        ) : (
          <PostingLoadState
            status={coverLetter.status === 'error' ? 'error' : 'loading'}
            subject="자기소개서"
            onRetry={retryCoverLetter}
          />
        )
      ) : portfolio.status === 'ready' ? (
        <PortfolioEditor
          key={postingId}
          portfolio={portfolio.portfolio}
          statuses={statuses}
          onDocumentChange={onDocumentChange}
          onSave={async (draft) => {
            await runPortfolioRequest(() => savePortfolio(draft), 'save');
            portfolioSaved();
          }}
          onDelete={() => runPortfolioRequest(removePortfolio, 'delete')}
        />
      ) : (
        <PostingLoadState
          status={portfolio.status === 'error' ? 'error' : 'loading'}
          subject="포트폴리오"
          onRetry={retryPortfolio}
        />
      )}
    </>
  );
}
