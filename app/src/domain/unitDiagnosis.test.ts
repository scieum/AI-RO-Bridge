import { expect, it } from 'vitest';
import { sampleData } from './sample';
import { firstLook, latestRound } from './signals';
import { assessmentClasses, assessmentsForClass, roundMean, unitResults } from './unitDiagnosis';

it('반·차수별 평균에서 미응시와 빈칸을 빼고 실제 0%를 포함한다', () => {
  const assessment = sampleData().assessments[0];
  const row = assessment.rows[0];
  assessment.rows = [
    { ...row, rate: 0 }, { ...row, studentId: '3-1-2', rate: 75 },
    { ...row, studentId: '3-1-3', rate: 90, absent: true },
    { ...row, studentId: '3-1-4', rate: null }, { ...row, round: 2, rate: 100 },
    { ...row, studentId: '3-2-1', rate: 100 },
  ];
  assessment.difficulty = [
    { round: 1, target: { kind: 'class', id: '3-2' }, rates: { 개념: 100 } },
    { round: 2, target: { kind: 'student', id: row.studentId }, rates: { 응용: 0 } },
  ];
  const [result] = unitResults([assessment], '3-1');
  expect(roundMean(result.rows, 1)).toEqual({ count: 2, mean: 37.5 });
  expect(roundMean(result.rows, 3)).toEqual({ count: 0, mean: null });
  expect(result.rounds).toEqual([1, 2]);
  expect(result.difficulty).toEqual([assessment.difficulty[1]]);
});

it('합친 평가를 학번의 반으로 나누고 각 반의 최근 차수에서 먼저 볼 학생을 센다', () => {
  const assessment = sampleData().assessments[0];
  const row = assessment.rows[0];
  assessment.rows = [
    { ...row, studentId: '3-1-1', rate: 10, round: 1 },
    { ...row, studentId: '3-1-2', rate: 90, round: 2 },
    { ...row, studentId: '3-2-1', rate: 10, round: 1 },
  ];
  assessment.difficulty = [{ target: { kind: 'class', id: '3-10' }, round: 1, rates: { 개념: 0 } }];
  const assessments = [assessment];
  expect(assessmentClasses({ assessments, students: [] })).toEqual(['3-1', '3-2', '3-10']);
  // 모의고사 등급표만 넣은 반도 학생 목록 반에 들어간다(등급표를 넣으면 students에 들어감)
  expect(assessmentClasses({ assessments: [], students: [{ id: '3-5-1', name: '김하나' }] })).toEqual(['3-5']);
  const first = latestRound(assessmentsForClass(assessments, '3-1')[0]);
  const second = latestRound(assessmentsForClass(assessments, '3-2')[0]);
  expect(first.rows.map(r => r.studentId)).toEqual(['3-1-2']);
  expect(firstLook(first).people).toBe(0);
  expect(second.rows.map(r => r.studentId)).toEqual(['3-2-1']);
  expect(firstLook(second).low).toBe(1);
  expect(second.difficulty).toEqual([]);
  expect(unitResults(assessments, '3-10')[0].difficulty).toEqual(assessment.difficulty);
  expect(assessmentsForClass(assessments, '3-3')).toEqual([]);
  expect(assessment.rows).toHaveLength(3);
});
