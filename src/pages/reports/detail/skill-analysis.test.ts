import { describe, expect, it } from 'vitest';

import { toReportView } from '@/lib/report-view-api';
import { reportAnalysisA, reportFitA } from '@/mocks/fixtures/report-analysis';

import { readSkillAnalysis } from './skill-analysis';

const id = '23400000-0000-4000-8000-00000000000a';
function skillFit(fit: object = reportFitA) {
  const view = toReportView({ interview_session_id: id, ...fit }, id);
  if (!view) throw new Error('가공 리포트가 필요합니다.');
  return view.skillFit;
}

describe('스킬핏 해석', () => {
  it('점수는 /report에서, 역량 사유는 원본에서 읽고 근거 질문 코드를 넘긴다', () => {
    const result = readSkillAnalysis(skillFit(), reportAnalysisA.skill_analysis);
    if (result.state !== 'ready') throw new Error('완성된 스킬핏 리포트가 필요합니다.');
    expect(result.technical).toMatchObject({
      label: '기술 정확성',
      score: 4,
      rationale: '캐시와 재검증 절차를 구분했습니다.',
    });
    expect(result.technical.quotes.map(({ quote }) => quote)).toEqual([
      'ETag로 캐시를 재검증합니다.',
    ]);
    expect(result.skills.map((s) => [s.label, s.score])).toEqual([
      ['성장가능성', 4],
      ['일관성', 3],
      ['문제해결력', 4],
      ['논리성', null],
      ['협업 및 팀워크', 5],
      ['대처능력', 3],
    ]);
    expect(result.skills[0]).toMatchObject({
      rationale: '실험 결과를 다음 작업에 반영했습니다.',
      evidenceQuestionCodes: ['S_02_00', 'S_02_01'],
    });
  });

  it('기술 정확성 인용문은 원본의 근거 ID 순서로 같은 기준의 활성 인용만 읽는다', () => {
    const first = { id: 'one', criterion: 'technical_accuracy', status: 'active', quote: ' 원문 ' };
    const result = readSkillAnalysis(skillFit(), {
      criteria_summary: {
        technical_accuracy: {
          assessment_status: 'scored',
          score: 4,
          evidence_ids: ['two', 'one', 'two', 'missing', 'other', 'old', 'blank', null],
        },
      },
      evidence: [
        first,
        { ...first, id: 'two' },
        { ...first, id: 'other', criterion: 'logic' },
        { ...first, id: 'old', status: 'retracted' },
        { ...first, id: 'blank', quote: '   ' },
        null,
      ],
    });
    if (result.state !== 'ready') throw new Error('기술 정확성 평가가 필요합니다.');
    expect(result.technical.quotes.map(({ id }) => id)).toEqual(['two', 'one']);
  });

  it('원본이 없거나 사유가 비면 평가 사유 미제공으로 보인다', () => {
    const fit = skillFit({
      ...reportFitA,
      skill_fit: {
        ...reportFitA.skill_fit,
        technical_accuracy: { level: null, description: null },
      },
    });
    const result = readSkillAnalysis(fit, null);
    if (result.state !== 'ready') throw new Error('역량 점수가 필요합니다.');
    expect(result.technical).toMatchObject({
      score: null,
      rationale: '평가 사유 미제공',
      quotes: [],
    });
    expect(result.skills.every(({ rationale }) => rationale === '평가 사유 미제공')).toBe(true);
  });

  it('역량 점수와 기술 정확성 등급이 모두 없으면 빈 분석이다', () => {
    expect(readSkillAnalysis(skillFit({}), reportAnalysisA.skill_analysis).state).toBe('empty');
  });

  it.each(['partial', 'failed'])('원본이 미완료 상태 %s이면 점수를 노출하지 않는다', (status) => {
    expect(readSkillAnalysis(skillFit(), { ...reportAnalysisA.skill_analysis, status }).state).toBe(
      'incomplete',
    );
  });
});
