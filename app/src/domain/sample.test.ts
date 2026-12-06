import { expect, it } from 'vitest';
import { parseBackup, toBackup } from './backup';
import { addSample, hasSample, removeSample } from './sample';
import { emptyData } from './types';

it('실제 학번이 이미 있는 반은 건너뛰고 백업 복원 후에도 샘플만 지운다', () => {
  const original = emptyData();
  original.students.push({ id: '3-1-2', name: '기존 학생' });
  const data = addSample(original);
  expect(data.assessments[0].classId).toBe('3-2');
  expect(addSample(data)).toEqual(data);
  const restored = parseBackup(toBackup(data));
  expect(restored.ok && removeSample(restored.data)).toEqual(original);
});

it('샘플 체험 뒤 추가한 상담 기록의 학생·평가·문항 연결을 보존한다', () => {
  const data = addSample(emptyData());
  const original = data.prescriptions[0];
  const saved = { ...original, id: 'teacher-note', sample: undefined, itemIds: [data.bank[0].id] };
  data.prescriptions.push(saved);
  const remaining = removeSample(data);
  expect(remaining.prescriptions).toEqual([saved]);
  expect(remaining.students.some(s => s.id === saved.studentId)).toBe(true);
  expect(remaining.assessments[0].id).toBe(saved.recheckAssessmentId);
  expect(remaining.bank[0].id).toBe(saved.itemIds[0]);
  expect(hasSample(remaining)).toBe(false);
});

it('v0.2에서 표시 없이 저장된 샘플도 찾아서 지우고, 교사가 넣은 자료는 남긴다', () => {
  // v0.2 샘플 모양: 반 3-1, 평가 ID 's-…', 목표 'sample-N-R', 처방 'sample-rx-N', sample 표시 없음
  const strip = <T extends { sample?: true }>(rows: T[]) => rows.map(({ sample: _, ...r }) => r as T);
  const s = addSample(emptyData());
  const ids = ['s-수열', 's-극한', 's-지수', 's-독서', 's-지수-재평가'];
  const v02 = { ...emptyData(),
    students: strip(s.students), mocks: strip(s.mocks),
    assessments: strip(s.assessments).slice(0, 5).map((a, i) => ({ ...a, id: ids[i] })),
    targets: strip(s.targets).map((t, i) => ({ ...t, id: `sample-${i + 1}-1` })),
    prescriptions: strip(s.prescriptions).slice(0, 2).map((p, i) => ({ ...p, id: `sample-rx-${i + 1}`, recheckAssessmentId: null })),
  };
  const mine = { id: '3-2-1', name: '실제 학생' };
  v02.students.push(mine);
  expect(hasSample(v02)).toBe(true);
  const left = removeSample(v02);
  expect(left.students).toEqual([mine]);
  expect([left.assessments, left.mocks, left.targets, left.prescriptions].every(r => r.length === 0)).toBe(true);
  expect(hasSample(left)).toBe(false);
});
