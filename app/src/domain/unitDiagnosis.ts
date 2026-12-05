import { byStudentId, classOf, type Assessment, type AssessmentRow, type Data, type DifficultyResult } from './types';

function difficultyClass({ target }: DifficultyResult) {
  return target.kind === 'class' ? target.id : classOf(target.id);
}

export function assessmentClasses(data: Pick<Data, 'students' | 'assessments'>) {
  const classes = new Set(data.students.map(s => classOf(s.id)));
  for (const assessment of data.assessments) {
    classes.add(assessment.classId);
    for (const row of assessment.rows) classes.add(classOf(row.studentId));
    for (const result of assessment.difficulty ?? []) classes.add(difficultyClass(result));
  }
  return [...classes].filter(Boolean).sort((a, b) => byStudentId(a + '-0', b + '-0'));
}

export function validRate(rate: unknown): rate is number {
  return typeof rate === 'number' && Number.isFinite(rate) && rate >= 0 && rate <= 100;
}

export function assessmentsForClass(assessments: Assessment[], classId: string | undefined): Assessment[] {
  return assessments.flatMap(assessment => {
    const rows = assessment.rows.filter(row => classOf(row.studentId) === classId);
    const difficulty = assessment.difficulty?.filter(result => difficultyClass(result) === classId);
    if (!rows.length && !difficulty?.length && assessment.classId !== classId) return [];
    return [{ ...assessment, rows, difficulty }];
  }).sort((a, b) => b.date.localeCompare(a.date));
}

export function unitResults(assessments: Assessment[], classId: string) {
  return assessmentsForClass(assessments, classId).map(assessment => {
    const { rows, difficulty = [] } = assessment;
    const rounds = [...new Set([...rows, ...difficulty].map(row => row.round))].sort((a, b) => a - b);
    return { assessment, rows, difficulty, rounds };
  });
}

export function roundMean(rows: AssessmentRow[], round: number) {
  const rates = rows.filter(row => row.round === round && !row.absent).map(row => row.rate).filter(validRate);
  return { count: rates.length, mean: rates.length ? rates.reduce((sum, rate) => sum + rate, 0) / rates.length : null };
}
