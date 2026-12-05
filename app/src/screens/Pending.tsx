import { useNavigate, useParams } from 'react-router-dom';
import { useData } from '../store/session';
import { Name } from '../ui';

/** 아직 만들지 않은 화면 자리. 설계서는 runs/2026-12-04-<화면>/plan/02-spec.md에 있다. */
export function Pending({ title }: { title: string }) {
  const nav = useNavigate(), { sid } = useParams(), data = useData();
  const student = sid ? data.students.find(s => s.id === sid) : undefined;
  return (
    <main>
      <section className="band tint"><div className="wrap">
        <button className="link" style={{ paddingLeft: 0 }} onClick={() => nav('/home')}>← 처음 화면</button>
        <h1 className="h1">{title}</h1>
        {student && <p className="title" style={{ marginTop: 8 }}><Name student={student} /> <span className="caption">{student.id}</span></p>}
        <p className="desc">이 화면은 다음 개발 단계에서 만들어요</p>
      </div></section>
      {student && (
        <section className="band"><div className="wrap">
          <button className="btn primary" onClick={() => nav(`/counsel/${student.id}?from=student`)}>상담카드 만들기</button>
        </div></section>
      )}
    </main>
  );
}
