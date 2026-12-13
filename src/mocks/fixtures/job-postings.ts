import { reportPostingFixtures } from './report-postings';

const STORAGE_KEY = 'weiver.mock.job-postings';

type MockJobPosting = {
  postingPublicId: string;
  companyName: string;
  positionName: string;
  description: string;
  url?: string;
};

/** 개발 mock에서 직접 등록한 공고. 최근 등록순이며 탭에서만 유지한다. */
export function registeredJobPostings(): MockJobPosting[] {
  return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]');
}

export function allJobPostings(): MockJobPosting[] {
  return [...registeredJobPostings(), ...reportPostingFixtures.map(({ posting }) => posting)];
}

export function addJobPosting(values: Omit<MockJobPosting, 'postingPublicId'>) {
  const posting = { ...values, postingPublicId: crypto.randomUUID() };
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify([posting, ...registeredJobPostings()]));
  return posting;
}
