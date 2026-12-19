import { describe, expect, it } from 'vitest';

import { getReportReasons } from '@/lib/report-analysis';
import { toReportView } from '@/lib/report-view-api';
import { reportFitA } from '@/mocks/fixtures/report-analysis';

import { readSkillAnalysis } from './skill-analysis';

const id = '23400000-0000-4000-8000-00000000000a';
const view = toReportView({ interview_session_id: id, ...reportFitA }, id);
if (!view) throw new Error('가공 리포트가 필요합니다.');
const { skillFit } = view;

describe('요약과 스킬핏의 사유 해석', () => {
  it('항목 키와 내부 역량이 다른 행의 사유를 다른 항목에 표시하지 않는다', () => {
    const analysis = {
      status: 'complete',
      criteria_summary: {
        learning: { criterion: 'logic', assessment_status: 'scored', score: 4, rationale: '논리' },
        logic: {
          criterion: 'logic',
          assessment_status: 'scored',
          score: 3,
          rationale: '대안을 비교했습니다.',
        },
      },
    };
    const reasons = getReportReasons(analysis);
    const skill = readSkillAnalysis(skillFit, analysis);
    expect(reasons.find((row) => row.label === '성장가능성')?.rationale).toBeNull();
    expect(reasons.find((row) => row.label === '논리성')?.rationale).toBe('대안을 비교했습니다.');
    if (skill.state !== 'ready') throw new Error('스킬핏 점수가 필요합니다.');
    expect(skill.skills.find((row) => row.key === 'learning')?.rationale).toBe('평가 사유 미제공');
    expect(skill.skills.find((row) => row.key === 'logic')?.rationale).toBe('대안을 비교했습니다.');
  });

  it('상태 필드가 없는 과거 원본의 사유도 두 화면에 같은 문장으로 보인다', () => {
    const analysis = {
      criteria_summary: {
        learning: { assessment_status: 'scored', score: 4, rationale: '학습 기록을 반영했습니다.' },
      },
    };
    expect(getReportReasons(analysis).find((row) => row.label === '성장가능성')).toMatchObject({
      rationale: '학습 기록을 반영했습니다.',
      unassessed: false,
    });
    const skill = readSkillAnalysis(skillFit, analysis);
    if (skill.state !== 'ready') throw new Error('스킬핏 점수가 필요합니다.');
    expect(skill.skills[0]).toMatchObject({ rationale: '학습 기록을 반영했습니다.', score: 4 });
  });
});
