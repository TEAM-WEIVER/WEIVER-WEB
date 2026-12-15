export const ANSWER_MAX_LENGTH = 1500;
const characterCountFormat = new Intl.NumberFormat('ko-KR');

export type CoverLetterQuestion = {
  id: string;
  question: string;
  answer: string;
};

export type CoverLetterDraft = {
  questions: CoverLetterQuestion[];
};

export function isQuestionComplete({ question, answer }: CoverLetterQuestion) {
  return (
    question.trim().length > 0 && answer.trim().length > 0 && answer.length <= ANSWER_MAX_LENGTH
  );
}

export const COVER_LETTER_EMPTY_MESSAGE = '문항을 1개 이상 추가해주세요.';
export const COVER_LETTER_INCOMPLETE_MESSAGE =
  '문항과 답변을 모두 작성해주세요. 답변은 1,500자까지예요.';

/** 저장 전 검증. 문제가 없으면 빈 문자열을 돌려준다. */
export function validateCoverLetter({ questions }: CoverLetterDraft) {
  if (questions.length === 0) return COVER_LETTER_EMPTY_MESSAGE;
  return questions.every(isQuestionComplete) ? '' : COVER_LETTER_INCOMPLETE_MESSAGE;
}

export function formatCharacterCount(answer: string) {
  return `${characterCountFormat.format(answer.length)} / ${characterCountFormat.format(ANSWER_MAX_LENGTH)}자`;
}
