import { Suspense, lazy } from 'react';
import { Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Settings = lazy(() => import('./pages/Settings'));

function App() {
  return (
    <div className="min-h-screen w-full flex flex-col bg-slate-950 text-slate-200 font-sans selection:bg-blue-500/30 overflow-x-hidden">
      <Navbar />
      <main className="flex-1 flex flex-col min-h-0 overflow-y-auto overflow-x-hidden w-full relative">
        <Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center text-slate-500 text-sm">
              Loading interface...
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}

export default App;
