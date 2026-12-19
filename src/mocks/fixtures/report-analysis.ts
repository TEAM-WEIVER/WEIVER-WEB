const repeatedAnswer = '다음 배포에서 입력 단계를 바꾸고 효과를 다시 확인했습니다.';

type Observation = {
  score: number | null;
  rationale: string;
  quotes: string[];
};

function skillAnalysis(observations: Record<string, Observation>) {
  const evidence = Object.entries(observations).flatMap(([criterion, { quotes }]) =>
    quotes.map((quote, i) => ({
      id: `${criterion}-${i + 1}`,
      criterion,
      turn_id: i + 1,
      quote,
      status: 'active',
    })),
  );
  const criteria_summary = Object.fromEntries(
    Object.entries(observations).map(([criterion, { score, rationale }]) => [
      criterion,
      {
        criterion,
        assessment_status: score === null ? 'not_observed' : 'scored',
        score,
        rationale,
        evidence_ids: evidence
          .filter((entry) => entry.criterion === criterion)
          .map((entry) => entry.id),
        context_evidence_ids: [],
      },
    ]),
  );
  return { status: 'complete', overall_score: null, criteria_summary, evidence };
}

function scored(score: number, rationale: string, ...quotes: string[]): Observation {
  return { score, rationale, quotes };
}

export const reportAnalysisA = {
  skill_analysis: skillAnalysis({
    technical_accuracy: scored(
      4,
      '캐시와 재검증 절차를 구분했습니다.',
      'ETag로 캐시를 재검증합니다.',
    ),
    learning: scored(4, '실험 결과를 다음 작업에 반영했습니다.', repeatedAnswer, repeatedAnswer),
    consistency: scored(
      3,
      '두 사례에서 같은 판단 기준을 적용했습니다.',
      '같은 기준으로 작업을 골랐습니다.',
    ),
    problem_solving: scored(
      4,
      '문제가 발생한 구간을 나눠 원인을 찾았습니다.',
      '단계별 이탈을 측정했습니다.',
    ),
    logic: { score: null, rationale: '판단 근거를 관찰할 답변이 없었습니다.', quotes: [] },
    collaboration: scored(
      5,
      '팀과 관찰 결과를 공유했습니다.',
      '디자이너와 같은 영상을 검토했습니다.',
    ),
    adaptability: scored(
      3,
      '일정이 바뀐 뒤 우선순위를 조정했습니다.',
      '먼저 고칠 부분을 다시 정했습니다.',
    ),
  }),
  culture_analysis: {
    culture_axis: { x_axis: 0.46, y_axis: 0.15 },
    culture_axis_scores: {
      openness_to_change: 0.84,
      self_enhancement: 0.76,
      conservation: 0.38,
      self_transcendence: 0.61,
    },
    extracted_culturefit: {
      자기방향: 0.88,
      자극: 0.79,
      쾌락: 0.85,
      성취: 0.82,
      권력: 0.7,
      안전: 0.46,
      순응: 0.36,
      전통: 0.32,
      호의: 0.67,
      보편주의: 0.55,
    },
  },
};

export const reportAnalysisB = {
  skill_analysis: skillAnalysis({
    technical_accuracy: scored(
      5,
      '성능 기록에서 병목 원인을 분리했습니다.',
      '메인 스레드 점유 시간을 확인했습니다.',
    ),
    learning: scored(
      5,
      '피드백을 검증할 새 실험을 설계했습니다.',
      '코드 리뷰에서 받은 피드백으로 측정 기준을 바꾸고 결과를 비교했습니다.',
    ),
    consistency: scored(
      4,
      '공유한 원칙을 일관되게 적용했습니다.',
      '지난 배포 때와 같은 기준을 적용했습니다.',
    ),
    problem_solving: scored(
      5,
      '지연 구간을 측정해 대상을 좁혔습니다.',
      '느린 요청을 찾아냈습니다.',
    ),
    logic: scored(4, '대안과 선택 근거를 설명했습니다.', '두 대안의 응답 시간을 비교했습니다.'),
    collaboration: scored(
      3,
      '동료의 지표를 함께 검토했습니다.',
      '동료가 제안한 지표를 확인했습니다.',
    ),
    adaptability: scored(4, '예상 밖 트래픽에 대응했습니다.', '요청을 분산했습니다.'),
  }),
  culture_analysis: {
    culture_axis: { x_axis: 0.12 },
    culture_axis_scores: { self_enhancement: 0.58, conservation: 0, self_transcendence: 0.72 },
    extracted_culturefit: { 자극: 0.67, 성취: 0.58, 안전: 0, 호의: 0.78, 보편주의: 0.66 },
  },
};

export const legacyReportAnalysis = {
  skill_analysis: {
    overall_score: 77,
    criteria_summary: {
      technical_accuracy: {
        assessment_status: 'scored',
        score: 4,
        rationale: '두 가지 접근법의 응답 시간을 측정하고 결과를 비교했습니다.',
      },
      learning: {
        assessment_status: 'scored',
        score: 4,
        rationale: '첫 구현의 한계를 짚고 다음 실험에서 확인할 변수를 제안했습니다.',
      },
      consistency: {
        assessment_status: 'scored',
        score: 3,
        rationale: '처음 제시한 성능 지표를 사례 전반에 일관되게 적용했습니다.',
      },
      problem_solving: {
        assessment_status: 'scored',
        score: 4,
        rationale: '느린 요청을 분리해 병목 구간부터 개선했습니다.',
      },
      logic: {
        assessment_status: 'scored',
        score: 4,
        rationale: '가설과 측정 결과를 구분해 변경 이유를 설명했습니다.',
      },
      collaboration: {
        assessment_status: 'scored',
        score: 3,
        rationale: '팀원과 성공 기준을 먼저 합의한 경험을 설명했습니다.',
      },
      adaptability: {
        assessment_status: 'not_observed',
        score: null,
        rationale: '계획이 바뀐 상황에 대한 답변이 없어 평가하기 어려워요.',
      },
    },
  },
  culture_analysis: { culture_axis: { x_axis: -0.2, y_axis: 0.1 } },
};

type SubTrait = [name: string, percentage: number];

function axis(key: string, name: string, percentage: number | null, ...traits: SubTrait[]) {
  return {
    key,
    name,
    percentage,
    sub_traits: traits.map(([trait, value]) => ({ name: trait, percentage: value })),
  };
}

function competency(key: string, name: string, percentage: number, codes: string[] = []) {
  return { key, name, percentage, evidence_question_codes: codes };
}

const skillTags = ['React', 'TypeScript'];

/** `GET /api/interviews/{id}/report`의 `skill_fit`·`culture_fit`. 원본 A를 서버 규칙으로 가공한 값이다. */
export const reportFitA = {
  skill_fit: {
    overall_score: 77,
    competencies: [
      competency('learning', '성장가능성', 80, ['S_02_00', 'S_02_01']),
      competency('consistency', '일관성', 60, ['S_03_00']),
      competency('problem_solving', '문제해결력', 80, ['S_04_00']),
      competency('collaboration', '협업 및 팀워크', 100, ['S_05_00']),
      competency('adaptability', '대처능력', 60, ['S_99_00']),
    ],
    technical_accuracy: { level: 4, description: '캐시와 재검증 절차를 구분했습니다.' },
    skill_tags: skillTags,
  },
  culture_fit: {
    culturefit_style: '공격적 혁신가',
    top_two_axes: [
      { key: 'openness_to_change', name: '자율·혁신', percentage: 84 },
      { key: 'self_enhancement', name: '성과·영향', percentage: 76 },
    ],
    axes: [
      axis('openness_to_change', '자율·혁신', 84, ['자기방향', 88], ['자극', 79], ['쾌락', 85]),
      axis('self_enhancement', '성과·영향', 76, ['성취', 82], ['권력', 70]),
      axis('conservation', '안정·질서', 38, ['안전', 46], ['순응', 36], ['전통', 32]),
      axis('self_transcendence', '관계·공동체', 61, ['호의', 67], ['보편주의', 55]),
    ],
  },
};

/** 원본 B를 가공한 값. 좌표가 없어 스타일이 null이고, 자율·혁신 점수와 일부 하위 가치가 빠졌다. */
export const reportFitB = {
  skill_fit: {
    overall_score: 86,
    competencies: [
      competency('learning', '성장가능성', 100, ['S_02_00']),
      competency('consistency', '일관성', 80, ['S_03_00']),
      competency('problem_solving', '문제해결력', 100, ['S_04_00']),
      competency('logic', '논리성', 80, ['S_05_00']),
      competency('collaboration', '협업 및 팀워크', 60, ['S_06_00']),
      competency('adaptability', '대처능력', 80, ['S_07_00']),
    ],
    technical_accuracy: { level: 5, description: '성능 기록에서 병목 원인을 분리했습니다.' },
    skill_tags: skillTags,
  },
  culture_fit: {
    culturefit_style: null,
    top_two_axes: [
      { key: 'self_transcendence', name: '관계·공동체', percentage: 72 },
      { key: 'self_enhancement', name: '성과·영향', percentage: 58 },
    ],
    axes: [
      axis('openness_to_change', '자율·혁신', null, ['자극', 67]),
      axis('self_enhancement', '성과·영향', 58, ['성취', 58]),
      axis('conservation', '안정·질서', 0, ['안전', 0]),
      axis('self_transcendence', '관계·공동체', 72, ['호의', 78], ['보편주의', 66]),
    ],
  },
};

/** 과거 원본을 가공한 값. 기술스택 키워드와 컬처핏 퍼센트가 없다. */
export const legacyReportFit = {
  skill_fit: {
    overall_score: 73,
    competencies: [
      competency('learning', '성장가능성', 80),
      competency('consistency', '일관성', 60),
      competency('problem_solving', '문제해결력', 80),
      competency('logic', '논리성', 80),
      competency('collaboration', '협업 및 팀워크', 60),
    ],
    technical_accuracy: {
      level: 4,
      description: '두 가지 접근법의 응답 시간을 측정하고 결과를 비교했습니다.',
    },
    skill_tags: [],
  },
  culture_fit: {
    culturefit_style: '전략적 수호자',
    top_two_axes: [],
    axes: [
      axis('openness_to_change', '자율·혁신', null),
      axis('self_enhancement', '성과·영향', null),
      axis('conservation', '안정·질서', null),
      axis('self_transcendence', '관계·공동체', null),
    ],
  },
};

function turn(question_code: string, sequence: number, question: string, answer: string) {
  return { question_code, sequence, question, answer };
}

/** `GET /api/interviews/{id}/transcript`의 `skill`·`culture`. */
export const reportTranscriptA = {
  skill: [
    turn('S_01_00', 1, 'HTTP 캐시를 어떻게 검증하나요?', 'ETag로 캐시를 재검증합니다.'),
    turn('S_02_00', 2, '실험 결과를 어떻게 반영했나요?', repeatedAnswer),
    turn('S_02_01', 3, '그 뒤에는 무엇을 바꿨나요?', repeatedAnswer),
    turn('S_03_00', 4, '작업 우선순위는 어떻게 정했나요?', '같은 기준으로 작업을 골랐습니다.'),
    turn('S_04_00', 5, '이탈 원인을 어떻게 찾았나요?', '단계별 이탈을 측정했습니다.'),
    turn('S_05_00', 6, '팀과 어떻게 협업했나요?', '디자이너와 같은 영상을 검토했습니다.'),
    turn('S_06_00', 7, '일정이 바뀌면 어떻게 하나요?', '먼저 고칠 부분을 다시 정했습니다.'),
  ],
  culture: [turn('C_01_00', 8, '선호하는 팀 문화는?', '새로운 시도를 함께하는 팀입니다.')],
};

export const reportTranscriptB = {
  skill: [
    turn('S_01_00', 1, '성능 병목을 어떻게 찾았나요?', '메인 스레드 점유 시간을 확인했습니다.'),
    turn(
      'S_02_00',
      2,
      '피드백을 받은 경험을 말해주세요.',
      '코드 리뷰에서 받은 피드백으로 측정 기준을 바꾸고 결과를 비교했습니다.',
    ),
    turn('S_03_00', 3, '원칙을 지킨 사례는?', '지난 배포 때와 같은 기준을 적용했습니다.'),
    turn('S_04_00', 4, '지연 문제를 어떻게 해결했나요?', '느린 요청을 찾아냈습니다.'),
    turn('S_05_00', 5, '대안은 어떻게 비교했나요?', '두 대안의 응답 시간을 비교했습니다.'),
    turn('S_06_00', 6, '동료와 어떻게 협업했나요?', '동료가 제안한 지표를 확인했습니다.'),
    turn('S_07_00', 7, '예상 밖 트래픽에는?', '요청을 분산했습니다.'),
  ],
  culture: [],
};

export const legacyReportTranscript = { skill: [], culture: [] };
