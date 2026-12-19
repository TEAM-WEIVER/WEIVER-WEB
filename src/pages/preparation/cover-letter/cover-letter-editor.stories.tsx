import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, mocked, within } from 'storybook/test';

import { withPreparationHeader } from '../../../../.storybook/decorators/preparation-header';

import { CoverLetterEditor } from './cover-letter-editor';

const existingQuestion = {
  id: 'motivation',
  question: '해당 직무에 지원하게 된 계기와 입사 후 이루고자 하는 목표를 기술해주세요.',
  answer: '사용자가 겪는 문제를 발견하고 더 편리한 서비스로 개선하고 싶습니다.',
};

const anotherQuestion = {
  id: 'experience',
  question: '지원 직무와 관련된 도전 경험과 이를 극복한 과정을 기술해주세요.',
  answer: '팀 프로젝트에서 사용성 테스트를 진행하고 개선점을 반영했습니다.',
};

const meta = {
  title: 'Pages/Documents/CoverLetter',
  component: CoverLetterEditor,
  parameters: { layout: 'fullscreen' },
  decorators: [withPreparationHeader],
  args: { onSave: fn(async () => {}), onDocumentChange: fn() },
} satisfies Meta<typeof CoverLetterEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithEntries: Story = {
  name: '작성 예시',
  args: { initialQuestions: [existingQuestion, anotherQuestion] },
};

export const Empty: Story = {
  name: '빈 화면',
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: '자기소개서', level: 1 })).toBeVisible();
    await expect(canvas.getByText('등록된 문항이 없습니다.')).toBeVisible();
    await expect(canvas.getByText('자기소개서', { selector: '[aria-current]' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(canvas.getByRole('progressbar', { name: '작성 진행률' })).toHaveAttribute(
      'value',
      '0',
    );
    await expect(canvas.getByRole('button', { name: '저장' })).toBeVisible();
    await expect(canvas.queryByRole('button', { name: '임시 저장' })).toBeNull();
  },
};

export const AddingQuestion: Story = {
  name: '문항 추가',
  args: { initialQuestions: [existingQuestion, anotherQuestion] },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: '문항 추가' }));
    const form = within(canvas.getByRole('form', { name: '문항 정보 입력' }));
    const question = form.getByRole('textbox', { name: /문항 내용/ });
    const answer = form.getByRole('textbox', { name: /자기소개서 본문 내용/ });
    const save = form.getByRole('button', { name: '문항 저장' });

    await expect(question).toHaveFocus();
    await expect(question).toBeRequired();
    await expect(answer).toBeRequired();
    await expect(
      canvas.getByRole('button', { name: `${existingQuestion.question} 수정` }),
    ).toBeDisabled();
    await expect(canvas.getByRole('progressbar', { name: '작성 진행률' })).toHaveAttribute(
      'value',
      '66',
    );
    await expect(answer).toHaveAttribute('maxlength', '1500');
    await expect(form.getByText('0 / 1,500자')).toBeVisible();
    await expect(answer).toHaveAccessibleDescription('0 / 1,500자');
    await userEvent.type(answer, '지원합니다.');
    await expect(form.getByText('6 / 1,500자')).toBeVisible();
    await expect(answer).toHaveAccessibleDescription('6 / 1,500자');
    await expect(save).toBeDisabled();

    // AC4: 작성 중인 새 문항의 빈 칸이 있으면 요청하지 않고 입력을 유지한다.
    await userEvent.click(canvas.getByRole('button', { name: '저장' }));
    await expect(canvas.getByRole('alert')).toHaveTextContent(
      '문항과 답변을 모두 작성해주세요. 답변은 1,500자까지예요.',
    );
    await expect(args.onSave).not.toHaveBeenCalled();
    await expect(answer).toHaveValue('지원합니다.');
  },
};

export const EditingQuestion: Story = {
  name: '문항 편집',
  args: { initialQuestions: [existingQuestion, anotherQuestion] },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: `${existingQuestion.question} 수정` }),
    );
    const form = within(canvas.getByRole('form', { name: '문항 정보 입력' }));
    const question = form.getByRole('textbox', { name: /문항 내용/ });
    const answer = form.getByRole('textbox', { name: /자기소개서 본문 내용/ });

    await expect(question).toHaveFocus();
    await expect(question).toHaveValue(existingQuestion.question);
    await expect(answer).toHaveValue(existingQuestion.answer);
    await userEvent.clear(question);
    await userEvent.type(question, '입사 후 어떤 목표를 이루고 싶나요?');
    await userEvent.clear(answer);
    await userEvent.type(answer, '사용성을 개선하겠습니다.');
    await expect(form.getByText('13 / 1,500자')).toBeVisible();

    // AC5: 열린 폼의 최신 값까지 저장하고, 성공하면 폼을 닫는다.
    await userEvent.click(canvas.getByRole('button', { name: '저장' }));
    await expect(args.onSave).toHaveBeenCalledOnce();
    await expect(args.onSave).toHaveBeenCalledWith({
      questions: [
        {
          ...existingQuestion,
          question: '입사 후 어떤 목표를 이루고 싶나요?',
          answer: '사용성을 개선하겠습니다.',
        },
        anotherQuestion,
      ],
    });
    await expect(canvas.queryByRole('form', { name: '문항 정보 입력' })).toBeNull();
    await expect(
      canvas.getByRole('heading', { name: '입사 후 어떤 목표를 이루고 싶나요?' }),
    ).toBeVisible();
  },
};

export const QuestionActions: Story = {
  name: '문항 추가·수정·삭제',
  play: async ({ args, canvas, userEvent }) => {
    const add = canvas.getByRole('button', { name: '문항 추가' });
    const draft = canvas.getByRole('button', { name: '저장' });

    await userEvent.click(add);
    let form = within(canvas.getByRole('form', { name: '문항 정보 입력' }));
    const question = '지원한 이유는 무엇인가요?';
    const answer = '사용자가 겪는 문제를 해결하고 싶습니다.';
    await userEvent.type(form.getByRole('textbox', { name: /문항 내용/ }), question);
    await userEvent.type(form.getByRole('textbox', { name: /자기소개서 본문 내용/ }), answer);
    await expect(canvas.getByRole('progressbar')).toHaveAttribute('value', '0');
    await userEvent.click(form.getByRole('button', { name: '문항 저장' }));
    await expect(canvas.getByRole('heading', { name: question })).toBeVisible();
    await expect(canvas.getByRole('progressbar', { name: '작성 진행률' })).toHaveAttribute(
      'value',
      '100',
    );
    await expect(args.onSave).not.toHaveBeenCalled();

    await userEvent.click(canvas.getByRole('button', { name: `${question} 수정` }));
    form = within(canvas.getByRole('form', { name: '문항 정보 입력' }));
    await userEvent.clear(form.getByRole('textbox', { name: /자기소개서 본문 내용/ }));
    await expect(canvas.getByRole('progressbar')).toHaveAttribute('value', '100');
    await userEvent.click(form.getByRole('button', { name: '취소' }));
    await expect(canvas.getByText(answer)).toBeVisible();

    await userEvent.click(canvas.getByRole('button', { name: `${question} 수정` }));
    form = within(canvas.getByRole('form', { name: '문항 정보 입력' }));
    const revisedAnswer = '서비스 접근성을 개선하겠습니다.';
    const answerField = form.getByRole('textbox', { name: /자기소개서 본문 내용/ });
    await userEvent.clear(answerField);
    await userEvent.type(answerField, revisedAnswer);
    await userEvent.click(form.getByRole('button', { name: '문항 저장' }));
    await expect(canvas.getByText(revisedAnswer)).toBeVisible();
    await expect(canvas.getByRole('progressbar')).toHaveAttribute('value', '100');

    await userEvent.click(canvas.getByRole('button', { name: `${question} 삭제` }));
    await expect(canvas.getByText('등록된 문항이 없습니다.')).toBeVisible();
    await expect(canvas.getByRole('progressbar')).toHaveAttribute('value', '0');
    // AC4: 문항이 0개면 요청하지 않는다.
    await userEvent.click(draft);
    await expect(canvas.getByRole('alert')).toHaveTextContent('문항을 1개 이상 추가해주세요.');
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

export const IncompleteSavedQuestion: Story = {
  name: '미완성 문항 불러오기',
  args: { initialQuestions: [existingQuestion, { ...anotherQuestion, answer: '   ' }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('progressbar')).toHaveAttribute('value', '50');
  },
};

export const ConfiguredQuestions: Story = {
  name: '문항별 완료 기준 설정',
  args: {
    initialQuestions: [existingQuestion],
    progressSections: [
      {
        id: 'motivation',
        isComplete: ({ questions }) =>
          questions.some(({ id, answer }) => id === 'motivation' && answer.trim().length >= 100),
      },
      { id: 'experience', included: false, isComplete: () => false },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('progressbar')).toHaveAttribute('value', '0');
  },
};

export const Saving: Story = {
  name: '저장 중 잠금',
  args: {
    initialQuestions: [existingQuestion, anotherQuestion],
    onSave: fn(() => new Promise<void>(() => {})),
  },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: `${existingQuestion.question} 수정` }),
    );
    const save = canvas.getByRole('button', { name: '저장' });
    await userEvent.click(save);
    await expect(args.onSave).toHaveBeenCalledOnce();
    // AC3·AC8: 요청 중에는 저장·문항 조작과 서류 탭 이동을 막는다.
    await expect(save).toBeDisabled();
    await expect(canvas.getByRole('button', { name: '문항 추가' })).toBeDisabled();
    await expect(
      canvas.getByRole('button', { name: `${anotherQuestion.question} 삭제` }),
    ).toBeDisabled();
    const form = within(canvas.getByRole('form', { name: '문항 정보 입력' }));
    await expect(form.getByRole('textbox', { name: /문항 내용/ })).toBeDisabled();
    await expect(form.getByRole('button', { name: '취소' })).toBeDisabled();
    const tabs = within(canvas.getByRole('navigation', { name: '작성 필요 서류' }));
    await expect(tabs.getByRole('button', { name: /이력서/ })).toBeDisabled();
    await expect(tabs.getByRole('button', { name: /포트폴리오/ })).toBeDisabled();
  },
};

export const SaveFailed: Story = {
  name: '저장 실패 후 재시도',
  args: {
    initialQuestions: [existingQuestion],
  },
  play: async ({ args, canvas, userEvent }) => {
    mocked(args.onSave).mockRejectedValueOnce(new Error('failed'));
    await userEvent.click(
      canvas.getByRole('button', { name: `${existingQuestion.question} 수정` }),
    );
    const form = within(canvas.getByRole('form', { name: '문항 정보 입력' }));
    const answer = form.getByRole('textbox', { name: /자기소개서 본문 내용/ });
    await userEvent.clear(answer);
    await userEvent.type(answer, '고친 답변');
    const save = canvas.getByRole('button', { name: '저장' });
    await userEvent.click(save);
    // AC6: 입력과 편집 폼을 유지하고 실패 문구를 보인다.
    await expect(canvas.getByRole('alert')).toHaveTextContent(
      '저장하지 못했어요. 다시 시도해주세요.',
    );
    await expect(answer).toHaveValue('고친 답변');
    await expect(save).toBeEnabled();
    await userEvent.click(save);
    await expect(args.onSave).toHaveBeenCalledTimes(2);
    await expect(canvas.queryByRole('alert')).toBeNull();
    await expect(canvas.queryByRole('form', { name: '문항 정보 입력' })).toBeNull();
  },
};

export const TooLongAnswer: Story = {
  name: '1,500자 초과 답변',
  args: { initialQuestions: [{ ...existingQuestion, answer: '가'.repeat(1501) }] },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: '저장' }));
    await expect(canvas.getByRole('alert')).toHaveTextContent(
      '문항과 답변을 모두 작성해주세요. 답변은 1,500자까지예요.',
    );
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};
