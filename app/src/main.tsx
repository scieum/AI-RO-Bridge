import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom';
import { About } from './screens/About';
import './styles.css';
import { SessionProvider, useSession } from './store/session';
import { TopBar } from './ui';
import { LockScreen } from './screens/Lock';
import { Home } from './screens/Home';
import { Counsel } from './screens/Counsel';
import { DataPanel } from './screens/DataPanel';
import { Pending } from './screens/Pending';
import { Bank, clearBankDocuments } from './screens/Bank';
import { Minimum } from './screens/Minimum';
import { Students } from './screens/Students';
import { Student } from './screens/Student';
import { Input } from './screens/Input';
import { Diagnosis } from './screens/Diagnosis';
import { Criteria } from './screens/Criteria';
import { UnitDiagnosis } from './screens/UnitDiagnosis';

function App() {
  const { phase, preview } = useSession();
  const [panel, setPanel] = useState(false);
  useEffect(() => clearBankDocuments, [preview, phase.kind]);
  if (phase.kind !== 'open') return <LockScreen />; // 잠금 화면은 앱 화면 위에 덮지 않고 바꾼다
  const open = () => setPanel(true);
  return (
    <div>
      <TopBar onData={open} />
      <Routes key={preview ? 'demo' : 'real'}>
        <Route path="/home" element={<Home onData={open} />} />
        <Route path="/counsel/:sid?" element={<Counsel />} />
        <Route path="/input" element={<Input onData={open} />} />
        <Route path="/diagnosis" element={<Diagnosis />} />
        <Route path="/standards" element={<UnitDiagnosis />} />
        <Route path="/criteria" element={<Criteria />} />
        <Route path="/minimum" element={<Minimum />} />
        <Route path="/students" element={<Students />} />
        <Route path="/student/:sid?" element={<Student />} />
        <Route path="/bank" element={<Bank />} />
        <Route path="*" element={<Pending title="찾는 화면이 없어요" />} />
      </Routes>
      {panel && !preview && <DataPanel onClose={() => setPanel(false)} />}
    </div>
  );
}

function Site() {
  const { pathname } = useLocation();
  const introduction = ['/', '/about', '/about/'].includes(pathname);
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = introduction ? 'AI-RO 브릿지 | 서비스 소개' : 'AI-RO 브릿지';
  }, [pathname, introduction]);
  return <SessionProvider active={!introduction}>{introduction ? <About /> : <App />}</SessionProvider>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><HashRouter><Site /></HashRouter></StrictMode>,
);
