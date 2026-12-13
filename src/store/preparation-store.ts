import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { ResumeDraft } from '@/pages/preparation/resume/_model/resume-sections';
import type { CoverLetterDraft } from '@/pages/preparation/cover-letter/_model/cover-letter';
import type { PortfolioDraft } from '@/pages/preparation/portfolio/portfolio-editor';
import {
  advanceResumeSource,
  withResumeEntryIds,
  type ResumeSource,
} from '@/pages/preparation/resume/_model/resume-source';

export type SaveResumeOptions = { source?: ResumeSource };

type PreparationState = {
  masterResume?: ResumeDraft;
  resumes: Record<string, ResumeDraft>;
  resumeSources: Record<string, ResumeSource>;
  coverLetters: Record<string, CoverLetterDraft>;
  portfolios: Record<string, PortfolioDraft>;
  saveMasterResume: (draft: ResumeDraft) => void;
  saveResume: (
    postingId: string,
    draft: ResumeDraft,
    options?: SaveResumeOptions,
  ) => ResumeSource | undefined;
  saveCoverLetter: (postingId: string, draft: CoverLetterDraft) => void;
  savePortfolio: (postingId: string, draft: PortfolioDraft) => void;
  reset: () => void;
};

const initialState = {
  masterResume: undefined,
  resumes: {},
  resumeSources: {},
  coverLetters: {},
  portfolios: {},
};

/** API 계약 확정 전의 탭 단위 임시 데이터. 서버에 등록/저장하지 않는다. */
export const usePreparationStore = create<PreparationState>()(
  persist(
    (set, get) => ({
      ...initialState,
      saveMasterResume: (draft) => set({ masterResume: withResumeEntryIds(draft) }),
      saveResume: (postingId, draft, options) => {
        const previous = get();
        const saved = withResumeEntryIds(draft);
        const source = options?.source ?? previous.resumeSources[postingId];
        const nextSource = source ? advanceResumeSource(source, saved) : undefined;
        // TODO(#153): API 계약 확정 후 공고 ID별 조회/저장 및 실패·재시도를 연결한다.
        // TODO(#205): 마스터본 반영 선택과 변경분 적용은 후속 이슈에서 구현한다.
        try {
          set({
            resumes: { ...previous.resumes, [postingId]: saved },
            resumeSources: nextSource
              ? { ...previous.resumeSources, [postingId]: nextSource }
              : previous.resumeSources,
          });
        } catch (error) {
          try {
            set(previous);
          } catch {
            /* persist가 실패해도 메모리 상태는 먼저 복원된다. */
          }
          throw error;
        }
        return nextSource;
      },
      saveCoverLetter: (postingId, draft) =>
        set((state) => ({
          coverLetters: { ...state.coverLetters, [postingId]: structuredClone(draft) },
        })),
      // File은 JSON으로 복원할 수 없으므로 현재 페이지 세션의 메모리에만 보관한다.
      savePortfolio: (postingId, draft) =>
        set((state) => ({
          portfolios: { ...state.portfolios, [postingId]: draft },
        })),
      reset: () => set(initialState),
    }),
    {
      name: 'weiver.preparation.drafts',
      version: 1,
      storage: createJSONStorage(() => sessionStorage),
      // TODO(#153): 공고 ID별 서류·마스터본 조회/저장 API로 교체한다.
      partialize: ({ masterResume, resumes, resumeSources, coverLetters }) => ({
        masterResume,
        resumes,
        resumeSources,
        coverLetters,
      }),
      merge: (persisted, current) => {
        const saved = persisted as Partial<PreparationState> | undefined;
        return {
          // 이전 버전이 저장한 공고 목록 등은 버리고 서류 임시 데이터만 복원한다.
          ...current,
          coverLetters: saved?.coverLetters ?? {},
          masterResume: saved?.masterResume ? withResumeEntryIds(saved.masterResume) : undefined,
          resumes: Object.fromEntries(
            Object.entries(saved?.resumes ?? {}).map(([id, draft]) => [
              id,
              withResumeEntryIds(draft),
            ]),
          ),
          resumeSources: saved?.resumeSources ?? {},
        };
      },
    },
  ),
);
