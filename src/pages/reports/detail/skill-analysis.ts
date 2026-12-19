import { isRecord } from '@/lib/is-record';
import { getSkillCriterionRows } from '@/lib/report-analysis';
import type { CompetencyKey, ReportSkillFit } from '@/lib/report-view-api';

type Evidence = { id: string; criterion: string; quote: string };

export type SkillAssessment = {
  key: CompetencyKey;
  label: string;
  score: number | null;
  rationale: string;
  evidenceQuestionCodes: string[];
};

export type TechnicalAssessment = {
  label: string;
  score: number | null;
  rationale: string;
  quotes: Evidence[];
};

type SkillResult =
  | { state: 'empty' | 'incomplete' }
  | { state: 'ready'; technical: TechnicalAssessment; skills: SkillAssessment[] };

const noRationale = '평가 사유 미제공';

function activeEvidence(records: unknown) {
  const evidence = new Map<string, Evidence>();
  if (!Array.isArray(records)) return evidence;

  for (const record of records) {
    if (
      isRecord(record) &&
      record.status === 'active' &&
      typeof record.id === 'string' &&
      record.id.trim() &&
      typeof record.criterion === 'string' &&
      typeof record.quote === 'string' &&
      record.quote.trim()
    ) {
      evidence.set(record.id, { id: record.id, criterion: record.criterion, quote: record.quote });
    }
  }
  return evidence;
}

/** 원본 report의 기술 정확성 근거 인용문을 근거 ID 순서대로 읽는다. */
function technicalQuotes(original: unknown, evidenceIds: string[]) {
  const evidence = activeEvidence(isRecord(original) ? original.evidence : null);
  const quotes: Evidence[] = [];
  for (const id of new Set(evidenceIds)) {
    const record = evidence.get(id);
    if (record?.criterion === 'technical_accuracy') quotes.push(record);
  }
  return quotes;
}

/**
 * 점수는 `/report`의 스킬핏에서, 역량 카드 사유·미완료 판정·기술 정확성 인용문은
 * `/report`에 없으므로 원본 `skill_analysis`에서 읽는다.
 */
export function readSkillAnalysis(skillFit: ReportSkillFit, original: unknown): SkillResult {
  if (isRecord(original) && (original.status === 'partial' || original.status === 'failed')) {
    return { state: 'incomplete' };
  }
  const { competencies, technicalAccuracy } = skillFit;
  if (technicalAccuracy.level === null && competencies.every(({ score }) => score === null)) {
    return { state: 'empty' };
  }

  const rows = getSkillCriterionRows(original);
  const technicalRow = rows.find(({ key }) => key === 'technical_accuracy');
  return {
    state: 'ready',
    technical: {
      label: '기술 정확성',
      score: technicalAccuracy.level,
      rationale: technicalAccuracy.description ?? noRationale,
      quotes: technicalQuotes(original, technicalRow?.evidenceIds ?? []),
    },
    skills: competencies.map(({ key, label, score, evidenceQuestionCodes }) => ({
      key,
      label,
      score,
      rationale: rows.find((row) => row.key === key)?.rationale ?? noRationale,
      evidenceQuestionCodes,
    })),
  };
}
