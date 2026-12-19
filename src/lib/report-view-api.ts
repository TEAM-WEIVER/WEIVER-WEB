import { z } from 'zod';

import { ApiError, apiRequest } from './api-client';
import { isRecord } from './is-record';

/** 서버 응답 순서와 같은 역량 6개. 응답에서 빠진 역량도 화면에는 `미평가`로 남긴다. */
export const competencies = [
  ['learning', '성장가능성'],
  ['consistency', '일관성'],
  ['problem_solving', '문제해결력'],
  ['logic', '논리성'],
  ['collaboration', '협업 및 팀워크'],
  ['adaptability', '대처능력'],
] as const;

export type CompetencyKey = (typeof competencies)[number][0];

/** 서버 응답 순서와 같은 문화 축 4개와 하위 가치. 빠진 값은 `미제공`으로 보인다. */
export const cultureAxes = [
  { key: 'openness_to_change', name: '자율·혁신', traits: ['자기방향', '자극', '쾌락'] },
  { key: 'self_enhancement', name: '성과·영향', traits: ['성취', '권력'] },
  { key: 'conservation', name: '안정·질서', traits: ['안전', '순응', '전통'] },
  { key: 'self_transcendence', name: '관계·공동체', traits: ['호의', '보편주의'] },
] as const;

export type ReportCompetency = {
  key: CompetencyKey;
  label: string;
  /** 1~5점. 응답에 없거나 해석할 수 없으면 null */
  score: number | null;
  evidenceQuestionCodes: string[];
};

export type ReportSkillFit = {
  overallScore: number | null;
  competencies: ReportCompetency[];
  technicalAccuracy: { level: number | null; description: string | null };
  skillTags: string[];
};

export type ReportCultureAxis = {
  key: string;
  name: string;
  percentage: number | null;
  traits: { name: string; percentage: number | null }[];
};

export type ReportCultureFit = {
  style: string | null;
  topAxes: { key: string; name: string; percentage: number }[];
  axes: ReportCultureAxis[];
};

export type ReportView = { skillFit: ReportSkillFit; cultureFit: ReportCultureFit };

export type TranscriptTurn = { questionCode: string; question: string; answer: string };
export type ReportTranscript = { skill: TranscriptTurn[] };
export type EvidenceTurn = { id: string; question: string; answer: string };

const text = z.string().trim().min(1).nullable().catch(null);
const percentage = z.int().min(0).max(100).nullable().catch(null);
const level = z.int().min(1).max(5).nullable().catch(null);
const textList = z
  .array(z.unknown())
  .catch([])
  .transform((items) => [
    ...new Set(items.filter((item): item is string => typeof item === 'string' && !!item.trim())),
  ]);

/** 배열이 아니거나 깨진 항목은 버리고 나머지만 남긴다. */
function parseEach<T extends z.ZodType>(schema: T, value: unknown): z.infer<T>[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

const competency = z.object({
  key: z.string(),
  percentage,
  evidence_question_codes: textList,
});
const axisScore = z.object({ key: z.string(), percentage: z.int().min(0).max(100) });
const axisDetail = z.object({
  key: z.string(),
  percentage,
  sub_traits: z.unknown(),
});
const subTrait = z.object({ name: z.string(), percentage: z.int().min(0).max(100) });

function toScore(value: number | null) {
  if (value === null || value % 20 !== 0 || value < 20) return null;
  return value / 20;
}

function toSkillFit(value: unknown): ReportSkillFit {
  const source = isRecord(value) ? value : {};
  const rows = parseEach(competency, source.competencies);
  const technical = isRecord(source.technical_accuracy) ? source.technical_accuracy : {};
  return {
    overallScore: percentage.parse(source.overall_score ?? null),
    competencies: competencies.map(([key, label]) => {
      const row = rows.find((item) => item.key === key);
      return {
        key,
        label,
        score: toScore(row?.percentage ?? null),
        evidenceQuestionCodes: row?.evidence_question_codes ?? [],
      };
    }),
    technicalAccuracy: {
      level: level.parse(technical.level ?? null),
      description: text.parse(technical.description ?? null),
    },
    skillTags: textList.parse(source.skill_tags),
  };
}

function toCultureFit(value: unknown): ReportCultureFit {
  const source = isRecord(value) ? value : {};
  const details = parseEach(axisDetail, source.axes);
  return {
    style: text.parse(source.culturefit_style ?? null),
    topAxes: parseEach(axisScore, source.top_two_axes)
      .flatMap((axis) => {
        const known = cultureAxes.find(({ key }) => key === axis.key);
        return known ? [{ key: known.key, name: known.name, percentage: axis.percentage }] : [];
      })
      .slice(0, 2),
    axes: cultureAxes.map(({ key, name, traits }) => {
      const detail = details.find((item) => item.key === key);
      const scores = parseEach(subTrait, detail?.sub_traits);
      return {
        key,
        name,
        percentage: detail?.percentage ?? null,
        traits: traits.map((trait) => ({
          name: trait,
          percentage: scores.find((item) => item.name === trait)?.percentage ?? null,
        })),
      };
    }),
  };
}

/** `/report` 응답을 화면 값으로 바꾼다. 다른 세션의 응답이면 null. */
export function toReportView(data: unknown, sessionId: string): ReportView | null {
  if (!isRecord(data)) return null;
  const id = data.interview_session_id;
  if (typeof id !== 'string' || id.toLowerCase() !== sessionId.toLowerCase()) return null;
  return { skillFit: toSkillFit(data.skill_fit), cultureFit: toCultureFit(data.culture_fit) };
}

function validSessionId(id: string) {
  const sessionId = id.toLowerCase();
  if (!z.guid().safeParse(sessionId).success) throw new ApiError('리포트를 찾을 수 없어요.', 404);
  return sessionId;
}

/** 리포트가 아직 없으면(`DETAIL_ANALYSIS_REPORT_NOT_FOUND`) null, 그 밖의 오류는 그대로 던진다. */
export async function loadReportView(id: string, signal?: AbortSignal): Promise<ReportView | null> {
  const sessionId = validSessionId(id);
  try {
    const { data } = await apiRequest<{ data: unknown }>(`/api/interviews/${sessionId}/report`, {
      signal,
    });
    const view = toReportView(data, sessionId);
    if (!view) throw new ApiError('리포트를 찾을 수 없어요.', 404);
    return view;
  } catch (error) {
    if (
      error instanceof ApiError &&
      !error.isReissueFailure &&
      error.status === 404 &&
      error.apiStatus === 'DETAIL_ANALYSIS_REPORT_NOT_FOUND'
    ) {
      return null;
    }
    throw error;
  }
}

const turn = z.object({
  question_code: z.string().trim().min(1),
  question: z.string(),
  answer: z.string(),
});

export function toReportTranscript(data: unknown, sessionId: string): ReportTranscript | null {
  if (!isRecord(data)) return null;
  const id = data.interview_session_id;
  if (typeof id !== 'string' || id.toLowerCase() !== sessionId.toLowerCase()) return null;
  return {
    skill: parseEach(turn, data.skill).map(({ question_code, question, answer }) => ({
      questionCode: question_code,
      question,
      answer,
    })),
  };
}

export async function loadReportTranscript(
  id: string,
  signal?: AbortSignal,
): Promise<ReportTranscript> {
  const sessionId = validSessionId(id);
  const { data } = await apiRequest<{ data: unknown }>(`/api/interviews/${sessionId}/transcript`, {
    signal,
  });
  const transcript = toReportTranscript(data, sessionId);
  if (!transcript) throw new ApiError('리포트를 찾을 수 없어요.', 404);
  return transcript;
}

/** 근거 질문 코드 순서대로 같은 코드의 문답을 모은다. */
export function findEvidenceTurns(
  transcript: ReportTranscript,
  questionCodes: readonly string[],
): EvidenceTurn[] {
  return questionCodes.flatMap((code) =>
    transcript.skill
      .filter(({ questionCode }) => questionCode === code)
      .map(({ question, answer }, index) => ({ id: `${code}-${index}`, question, answer })),
  );
}
