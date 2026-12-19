import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import PreparationNewPage from './page';

afterEach(cleanup);

describe('PreparationNewPage', () => {
  it('등록 중에는 목록으로 돌아갈 수 없고 실패하면 다시 돌아갈 수 있다', async () => {
    let fail!: (error: Error) => void;
    const onSubmit = vi.fn(
      () =>
        new Promise<void>((_, reject) => {
          fail = reject;
        }),
    );
    const onBack = vi.fn();
    const user = userEvent.setup();
    render(<PreparationNewPage onBack={onBack} onSubmit={onSubmit} />);
    const back = screen.getByRole('button', { name: '지원 공고 목록' });

    await user.type(screen.getByRole('textbox', { name: '회사명 *' }), '위버');
    await user.type(screen.getByRole('textbox', { name: '포지션명 *' }), '개발자');
    await user.type(screen.getByRole('textbox', { name: '채용 공고 내용 *' }), 'React');
    await user.click(screen.getByRole('button', { name: '공고 등록하기' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(back).toBeDisabled();
    await user.click(back);
    expect(onBack).not.toHaveBeenCalled();

    fail(new Error('failed'));
    await waitFor(() => expect(back).toBeEnabled());
    expect(screen.getByRole('alert')).toHaveTextContent('공고를 등록하지 못했어요.');
  });
});
