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
