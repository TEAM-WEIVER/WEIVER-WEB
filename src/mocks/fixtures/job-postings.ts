import { reportPostingFixtures } from './report-postings';

const STORAGE_KEY = 'weiver.mock.job-postings';
const EDITS_STORAGE_KEY = 'weiver.mock.job-posting-edits';

type MockJobPosting = {
  postingPublicId: string;
  companyName: string;
  positionName: string;
  description: string;
  url?: string;
};

export type MockJobPostingUpdate = {
  companyName?: string;
  positionName?: string;
  description?: string;
  url?: string | null;
};

/** 개발 mock에서 직접 등록한 공고. 최근 등록순이며 탭에서만 유지한다. */
export function registeredJobPostings(): MockJobPosting[] {
  return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]');
}

/** 고정 fixture 공고를 수정한 결과. 공고 ID별로 덮어쓰며 탭에서만 유지한다. */
function editedFixtures(): Record<string, MockJobPosting> {
  return JSON.parse(sessionStorage.getItem(EDITS_STORAGE_KEY) ?? '{}');
}

export function allJobPostings(): MockJobPosting[] {
  const edits = editedFixtures();
  return [
    ...registeredJobPostings(),
    ...reportPostingFixtures.map(({ posting }) => edits[posting.postingPublicId] ?? posting),
  ];
}

export function addJobPosting(values: Omit<MockJobPosting, 'postingPublicId'>) {
  const posting = { ...values, postingPublicId: crypto.randomUUID() };
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify([posting, ...registeredJobPostings()]));
  return posting;
}

/** 생략한 항목은 유지하고 `url: null`이면 URL을 지운다. 없는 공고면 `null`을 돌려준다. */
export function updateJobPosting(postingPublicId: string, update: MockJobPostingUpdate) {
  const current = allJobPostings().find((posting) => posting.postingPublicId === postingPublicId);
  if (!current) return null;
  const { url, ...rest } = update;
  const { url: currentUrl, ...base } = current;
  const nextUrl = url === undefined ? currentUrl : (url ?? undefined);
  const next: MockJobPosting = { ...base, ...rest, ...(nextUrl ? { url: nextUrl } : {}) };
  const registered = registeredJobPostings();
  if (registered.some((posting) => posting.postingPublicId === postingPublicId))
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(
        registered.map((posting) => (posting.postingPublicId === postingPublicId ? next : posting)),
      ),
    );
  else
    sessionStorage.setItem(
      EDITS_STORAGE_KEY,
      JSON.stringify({ ...editedFixtures(), [postingPublicId]: next }),
    );
  return next;
}
