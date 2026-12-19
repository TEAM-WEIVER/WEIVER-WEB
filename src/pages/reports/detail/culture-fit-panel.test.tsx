import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { reportFitA } from '@/mocks/fixtures/report-analysis';

import { viewA, viewB, viewOf } from '../_storybook/report-views';
import { CultureFitPanel } from './culture-fit-panel';

afterEach(cleanup);

function renderCulture(cultureFit: object) {
  return render(
    <CultureFitPanel
      interviewSessionId="session-a"
      cultureFit={viewOf({ ...reportFitA, culture_fit: cultureFit }).cultureFit}
    />,
  );
}

describe('컬처핏 분석', () => {
  it('/report의 스타일·상위 2축·4축·하위 가치 퍼센트를 그대로 보인다', () => {
    render(<CultureFitPanel interviewSessionId="a" cultureFit={viewA.cultureFit} />);
    expect(screen.getByRole('heading', { name: '공격적 혁신가' })).toBeVisible();
    const ranked = within(screen.getByRole('list', { name: '상위 축' })).getAllByRole('listitem');
    expect(ranked.map((item) => item.textContent)).toEqual(['자율·혁신 84%', '성과·영향 76%']);
    const cards = screen.getAllByRole('article');
    expect(cards).toHaveLength(4);
    expect(within(cards[0]).getByText('84%', { exact: true })).toBeVisible();
    expect(within(cards[0]).getByText('자기방향').nextElementSibling).toHaveTextContent('88%');
    expect(within(cards[3]).getByText('보편주의').nextElementSibling).toHaveTextContent('55%');
  });

  it('스타일이 null이면 미제공, 명시적 0과 빠진 하위 가치를 구분한다', () => {
    render(<CultureFitPanel interviewSessionId="b" cultureFit={viewB.cultureFit} />);
    expect(screen.getByRole('heading', { name: '미제공' })).toBeVisible();
    const cards = screen.getAllByRole('article');
    expect(within(cards[0]).getAllByText('미제공')).toHaveLength(3);
    expect(within(cards[2]).getAllByText('0%')).toHaveLength(2);
    expect(within(cards[2]).getAllByText('미제공')).toHaveLength(2);
  });

  it('상위 축이 없으면 상위 축 미제공을 보인다', () => {
    renderCulture({ ...reportFitA.culture_fit, top_two_axes: [] });
    expect(screen.getByText('상위 축 미제공')).toBeVisible();
  });

  it.each([
    {},
    { culturefit_style: null, top_two_axes: [], axes: [] },
    {
      axes: [{ key: 'conservation', percentage: null, sub_traits: [] }],
    },
  ])('컬처핏 값이 모두 없으면 해당 회차 안내를 표시한다', (empty) => {
    renderCulture(empty);
    expect(screen.getByRole('status')).toHaveTextContent('이 회차의 컬처핏 분석이 없습니다.');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('다른 회차로 교체하면 열린 축 근거를 닫고 새 회차 값을 읽는다', () => {
    const { rerender } = render(
      <CultureFitPanel interviewSessionId="session-a" cultureFit={viewA.cultureFit} />,
    );
    fireEvent.click(screen.getByRole('button', { name: '안정·질서 AI 스크립트 확인하기' }));
    expect(screen.getByRole('dialog', { name: '안정·질서 답변 근거' })).toBeVisible();
    rerender(<CultureFitPanel interviewSessionId="session-b" cultureFit={viewB.cultureFit} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '미제공' })).toBeVisible();
  });
});
