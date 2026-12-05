import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Route, Routes } from 'react-router-dom';
import './styles.css';
import { SessionProvider, useSession } from './store/session';
import { TopBar } from './ui';
import { LockScreen } from './screens/Lock';
import { Home } from './screens/Home';
import { Counsel } from './screens/Counsel';
import { DataPanel } from './screens/DataPanel';
import { Pending } from './screens/Pending';
import { Bank } from './screens/Bank';
import { Minimum } from './screens/Minimum';
import { Student } from './screens/Student';
import { Input } from './screens/Input';
import { Diagnosis } from './screens/Diagnosis';
import { Criteria } from './screens/Criteria';
import { UnitDiagnosis } from './screens/UnitDiagnosis';

function App() {
  const { phase } = useSession();
  const [panel, setPanel] = useState(false);
  if (phase.kind !== 'open') return <LockScreen />; // 잠금 화면은 앱 화면 위에 덮지 않고 바꾼다
  const open = () => setPanel(true);
  return (
    <div>
      <TopBar onData={open} />
      <Routes>
        <Route path="/" element={<Home onData={open} />} />
        <Route path="/home" element={<Home onData={open} />} />
        <Route path="/counsel/:sid?" element={<Counsel />} />
        <Route path="/input" element={<Input />} />
        <Route path="/diagnosis" element={<Diagnosis />} />
        <Route path="/standards" element={<UnitDiagnosis />} />
        <Route path="/criteria" element={<Criteria />} />
        <Route path="/minimum" element={<Minimum />} />
        <Route path="/student/:sid?" element={<Student />} />
        <Route path="/bank" element={<Bank />} />
        <Route path="*" element={<Pending title="찾는 화면이 없어요" />} />
      </Routes>
      {panel && <DataPanel onClose={() => setPanel(false)} />}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><SessionProvider><HashRouter><App /></HashRouter></SessionProvider></StrictMode>,
);
