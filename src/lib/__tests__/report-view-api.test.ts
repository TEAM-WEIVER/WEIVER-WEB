import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  legacyReportFit,
  reportFitA,
  reportFitB,
  reportTranscriptA,
} from '@/mocks/fixtures/report-analysis';

import { ApiError, apiRequest } from '../api-client';
import {
  findEvidenceTurns,
  loadReportTranscript,
  loadReportView,
  toReportTranscript,
  toReportView,
} from '../report-view-api';

vi.mock('../api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api-client')>()),
  apiRequest: vi.fn(),
}));

const sessionId = '23400000-0000-4000-8000-00000000000a';
const signal = new AbortController().signal;
const request = vi.mocked(apiRequest);

beforeEach(() => request.mockReset());

function view(fit: object) {
  const result = toReportView({ interview_session_id: sessionId, ...fit }, sessionId);
  if (!result) throw new Error('가공 리포트가 필요합니다.');
  return result;
}

describe('가공 리포트 변환', () => {
  it('스킬핏 총점·역량 6개·기술 정확성·기술스택 키워드를 화면 값으로 바꾼다', () => {
    const { skillFit } = view(reportFitA);
    expect(skillFit.overallScore).toBe(77);
    expect(skillFit.competencies.map(({ label, score }) => [label, score])).toEqual([
      ['성장가능성', 4],
      ['일관성', 3],
      ['문제해결력', 4],
      ['논리성', null],
      ['협업 및 팀워크', 5],
      ['대처능력', 3],
    ]);
    expect(skillFit.competencies[0].evidenceQuestionCodes).toEqual(['S_02_00', 'S_02_01']);
    expect(skillFit.competencies[3].evidenceQuestionCodes).toEqual([]);
    expect(skillFit.technicalAccuracy).toEqual({
      level: 4,
      description: '캐시와 재검증 절차를 구분했습니다.',
    });
    expect(skillFit.skillTags).toEqual(['React', 'TypeScript']);
  });

  it('컬처핏 스타일·상위 2축·고정 순서의 4축과 하위 가치를 읽고 빠진 값은 null로 둔다', () => {
    expect(view(reportFitA).cultureFit.topAxes).toEqual([
      { key: 'openness_to_change', name: '자율·혁신', percentage: 84 },
      { key: 'self_enhancement', name: '성과·영향', percentage: 76 },
    ]);
    const { cultureFit } = view(reportFitB);
    expect(cultureFit.style).toBeNull();
    expect(cultureFit.axes.map(({ name, percentage }) => [name, percentage])).toEqual([
      ['자율·혁신', null],
      ['성과·영향', 58],
      ['안정·질서', 0],
      ['관계·공동체', 72],
    ]);
    expect(cultureFit.axes[0].traits).toEqual([
      { name: '자기방향', percentage: null },
      { name: '자극', percentage: 67 },
      { name: '쾌락', percentage: null },
    ]);
  });

  it('빈 값·범위 밖 값·형식 오류를 미제공으로 바꾼다', () => {
    const result = view({
      skill_fit: {
        overall_score: null,
        competencies: [
          { key: 'learning', percentage: 70, evidence_question_codes: ['S_01_00', 'S_01_00', ' '] },
          { key: 'logic', percentage: 0 },
          { key: 'unknown', percentage: 80 },
          null,
        ],
        technical_accuracy: { level: null, description: '  ' },
        skill_tags: ['Java', '', 3, 'Java'],
      },
      culture_fit: {
        culturefit_style: ' ',
        top_two_axes: [
          { key: 'unknown', percentage: 50 },
          { key: 'conservation', percentage: 101 },
        ],
        axes: [
          { key: 'conservation', percentage: 120, sub_traits: [{ name: '안전', percentage: 5 }] },
        ],
      },
    });
    expect(result.skillFit.overallScore).toBeNull();
    expect(result.skillFit.competencies[0]).toMatchObject({
      score: null,
      evidenceQuestionCodes: ['S_01_00'],
    });
    expect(result.skillFit.competencies[3].score).toBeNull();
    expect(result.skillFit.technicalAccuracy).toEqual({ level: null, description: null });
    expect(result.skillFit.skillTags).toEqual(['Java']);
    expect(result.cultureFit.style).toBeNull();
    expect(result.cultureFit.topAxes).toEqual([]);
    expect(result.cultureFit.axes[2].percentage).toBeNull();
    expect(result.cultureFit.axes[2].traits[0].percentage).toBe(5);
    expect(view({}).skillFit.competencies.every(({ score }) => score === null)).toBe(true);
  });

  it('다른 세션의 응답이면 화면 값을 만들지 않는다', () => {
    expect(
      toReportView({ interview_session_id: 'other', ...legacyReportFit }, sessionId),
    ).toBeNull();
    expect(toReportView(null, sessionId)).toBeNull();
    expect(toReportTranscript({ interview_session_id: 'other', skill: [] }, sessionId)).toBeNull();
  });
});

describe('가공 리포트 조회', () => {
  it('세션 ID를 소문자로 바꿔 `/report`를 요청한다', async () => {
    request.mockResolvedValue({ data: { interview_session_id: sessionId, ...reportFitA } });
    await expect(loadReportView(sessionId.toUpperCase(), signal)).resolves.toMatchObject({
      skillFit: { overallScore: 77 },
    });
    expect(request).toHaveBeenCalledWith(`/api/interviews/${sessionId}/report`, { signal });
  });

  it('리포트가 아직 없으면 null, 그 밖의 오류는 그대로 던진다', async () => {
    request.mockRejectedValueOnce(new ApiError('없음', 404, 'DETAIL_ANALYSIS_REPORT_NOT_FOUND'));
    await expect(loadReportView(sessionId)).resolves.toBeNull();
    for (const error of [
      new ApiError('세션 없음', 404, 'INTERVIEW_SESSION_NOT_FOUND'),
      new ApiError('권한 없음', 403),
      new ApiError('재발급', 404, 'DETAIL_ANALYSIS_REPORT_NOT_FOUND', undefined, {
        isReissueFailure: true,
      }),
    ]) {
      request.mockRejectedValueOnce(error);
      await expect(loadReportView(sessionId)).rejects.toBe(error);
    }
  });

  it('형식이 잘못된 주소는 요청하지 않고, 다른 세션 응답은 404로 처리한다', async () => {
    await expect(loadReportView('a/b')).rejects.toMatchObject({ status: 404 });
    await expect(loadReportTranscript('a/b')).rejects.toMatchObject({ status: 404 });
    expect(request).not.toHaveBeenCalled();
    request.mockResolvedValue({ data: { interview_session_id: 'other' } });
    await expect(loadReportView(sessionId)).rejects.toMatchObject({ status: 404 });
    await expect(loadReportTranscript(sessionId)).rejects.toMatchObject({ status: 404 });
  });
});

describe('면접 스크립트', () => {
  it('기술 면접 문답을 읽고 깨진 문답은 버린다', async () => {
    request.mockResolvedValue({
      data: {
        interview_session_id: sessionId,
        skill: [...reportTranscriptA.skill.slice(0, 1), { question_code: '', answer: '-' }],
        culture: reportTranscriptA.culture,
      },
    });
    await expect(loadReportTranscript(sessionId, signal)).resolves.toEqual({
      skill: [
        {
          questionCode: 'S_01_00',
          question: 'HTTP 캐시를 어떻게 검증하나요?',
          answer: 'ETag로 캐시를 재검증합니다.',
        },
      ],
    });
    expect(request).toHaveBeenCalledWith(`/api/interviews/${sessionId}/transcript`, { signal });
  });

  it('근거 질문 코드 순서대로 같은 코드의 문답을 모으고 없는 코드는 건너뛴다', () => {
    const transcript = toReportTranscript(
      { interview_session_id: sessionId, ...reportTranscriptA },
      sessionId,
    );
    if (!transcript) throw new Error('스크립트가 필요합니다.');
    expect(
      findEvidenceTurns(transcript, ['S_04_00', 'S_99_00', 'S_02_00']).map(
        ({ question }) => question,
      ),
    ).toEqual(['이탈 원인을 어떻게 찾았나요?', '실험 결과를 어떻게 반영했나요?']);
    expect(findEvidenceTurns(transcript, [])).toEqual([]);
  });
});
