import { useState, useEffect, useRef } from 'react';
import { Play, Activity, Clock, FileWarning, ExternalLink, CheckCircle, XCircle, ChevronDown, ChevronLeft, ChevronRight, Zap, Check, Sparkles } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';
import ReactMarkdown from 'react-markdown';
import type { Project } from '../types';

interface TestResult {
  name: string;
  status: 'passed' | 'failed' | 'skipped';
  durationMs?: number;
  details?: string;
  type?: 'ui' | 'functional' | 'load' | 'performance';
}

interface TestRun {
  url: string;
  timestamp: string;
  tests: TestResult[];
  summary: { passed: number; failed: number; skipped: number; total: number; success: boolean };
}

export type SuiteId = 'ui' | 'functional' | 'load' | 'performance';

const TEST_SUITES: { id: SuiteId; label: string; color: string }[] = [
  { id: 'ui', label: 'UI Tests', color: 'blue' },
  { id: 'functional', label: 'Functional Tests', color: 'indigo' },
  { id: 'load', label: 'Load Tests', color: 'amber' },
  { id: 'performance', label: 'Performance', color: 'emerald' },
];

function CustomSelect({ 
  value, 
  onChange, 
  options, 
  placeholder = "Select an option" 
}: { 
  value: string; 
  onChange: (val: string) => void; 
  options: { label: string; value: string }[];
  placeholder?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const selectRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (selectRef.current && !selectRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedOption = options.find(o => o.value === value);
  const isDisabled = options.length === 0;

  return (
    <div className="relative z-50" ref={selectRef}>
      <div 
        className="w-full bg-slate-950 border border-slate-700 text-white py-3 pl-4 pr-10 rounded-xl cursor-pointer hover:border-slate-600 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
        onClick={() => {
          if (!isDisabled) {
            setIsOpen(!isOpen);
          }
        }}
        tabIndex={isDisabled ? -1 : 0}
      >
        <span className={`block truncate text-sm ${isDisabled ? 'text-slate-500' : ''}`}>
          {selectedOption
            ? selectedOption.label
            : isDisabled
              ? 'No endpoints found'
              : placeholder}
        </span>
        {!isDisabled && (
          <ChevronDown
            className={`absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition-transform ${
              isOpen ? 'rotate-180' : ''
            }`}
            size={18}
          />
        )}
      </div>
      
      {isOpen && !isDisabled && (
        <div className="absolute z-[100] w-full mt-2 bg-slate-900 border border-slate-700 rounded-xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-2">
          <div className="max-h-60 overflow-y-auto custom-scrollbar p-2 flex flex-col gap-1">
            {options.map((option) => (
              <div
                key={option.value}
                className={`px-3 py-2.5 rounded-lg cursor-pointer transition-colors text-sm ${value === option.value ? 'bg-blue-600 text-white font-medium' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
                onClick={() => {
                  onChange(option.value);
                  setIsOpen(false);
                }}
              >
                {option.label}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Multi-select dropdown for test suites with "All" toggle.
 */
function MultiSelectSuite({
  selected,
  onChange,
}: {
  selected: SuiteId[];
  onChange: (ids: SuiteId[]) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const allSelected = selected.length === TEST_SUITES.length;

  const toggleAll = () => {
    if (allSelected) {
      onChange(['ui']); // Can't deselect everything, default to UI
    } else {
      onChange(TEST_SUITES.map(s => s.id));
    }
  };

  const toggleSuite = (id: SuiteId) => {
    if (selected.includes(id)) {
      const next = selected.filter(s => s !== id);
      if (next.length === 0) return; // Must have at least one
      onChange(next);
    } else {
      onChange([...selected, id]);
    }
  };

  const getLabel = () => {
    if (allSelected) return 'All Tests';
    return selected.map(id => TEST_SUITES.find(s => s.id === id)!.label).join(', ');
  };

  return (
    <div className="relative z-50" ref={ref}>
      <div
        className="w-full bg-slate-950 border border-slate-700 text-white py-3 pl-4 pr-10 rounded-xl cursor-pointer hover:border-slate-600 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
        onClick={() => setIsOpen(!isOpen)}
        tabIndex={0}
      >
        <span className="block truncate text-sm">{getLabel()}</span>
        <ChevronDown className={`absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} size={18} />
      </div>

      {isOpen && (
        <div className="absolute z-[100] w-full mt-2 bg-slate-900 border border-slate-700 rounded-xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-2">
          <div className="p-2 flex flex-col gap-1">
            {/* All option */}
            <div
              className={`px-3 py-2.5 rounded-lg cursor-pointer transition-colors text-sm flex items-center gap-3 ${allSelected ? 'bg-blue-600 text-white font-medium' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
              onClick={toggleAll}
            >
              <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${allSelected ? 'bg-white border-white' : 'border-slate-600'}`}>
                {allSelected && <Check size={12} className="text-blue-600" />}
              </div>
              All Tests
            </div>

            <div className="h-px bg-slate-800 my-1" />

            {/* Individual suites */}
            {TEST_SUITES.map((suite) => {
              const isChecked = selected.includes(suite.id);
              const colorClasses: Record<string, string> = {
                blue: 'text-blue-400',
                indigo: 'text-indigo-400',
                amber: 'text-amber-400',
                emerald: 'text-emerald-400',
              };
              return (
                <div
                  key={suite.id}
                  className={`px-3 py-2.5 rounded-lg cursor-pointer transition-colors text-sm flex items-center gap-3 ${isChecked ? 'bg-slate-800 text-white font-medium' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
                  onClick={() => toggleSuite(suite.id)}
                >
                  <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${isChecked ? 'bg-blue-500 border-blue-500' : 'border-slate-600'}`}>
                    {isChecked && <Check size={12} className="text-white" />}
                  </div>
                  <span className={isChecked ? colorClasses[suite.color] : ''}>{suite.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}


export default function Dashboard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [selectedEndpoint, setSelectedEndpoint] = useState<string>('');
  const [selectedSuites, setSelectedSuites] = useState<SuiteId[]>(['ui', 'functional', 'load', 'performance']);
  const [viewType, setViewType] = useState<SuiteId>('ui');

  const [isTesting, setIsTesting] = useState(false);
  const [results, setResults] = useState<TestRun | null>(null);
  const [error, setError] = useState('');

  const [aiInsights, setAiInsights] = useState<string | null>(null);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('projects');
    if (saved) {
      const parsed = JSON.parse(saved);
      setProjects(parsed);
    } else {
      const oldUrl = localStorage.getItem('targetUrl');
      if (oldUrl) {
        const fallbackProj: Project = { id: 'legacy', name: 'Legacy Config', baseUrl: oldUrl, endpoints: ['/'], auth: { type: 'none' } };
        setProjects([fallbackProj]);
      }
    }
  }, []);

  useEffect(() => {
    setError('');
    setAiInsights(null);

    if (!selectedProject || !selectedEndpoint) {
      setResults(null);
      return;
    }

    const storageKey = `testResults_${selectedProject.id}_${selectedEndpoint}`;
    try {
      const saved = localStorage.getItem(storageKey);
      if (!saved) {
        setResults(null);
        return;
      }
      const parsed = JSON.parse(saved) as TestRun;
      setResults(parsed);
    } catch (err) {
      console.error('Failed to restore test results from localStorage', err);
      setResults(null);
    }
  }, [selectedProject, selectedEndpoint]);

  // Keep viewType in sync with selected suites
  useEffect(() => {
    if (!selectedSuites.includes(viewType)) {
      setViewType(selectedSuites[0]);
    }
    setAiInsights(null);
  }, [selectedSuites, viewType]);

  const handleProjectSelect = (projectId: string) => {
    const p = projects.find(proj => proj.id === projectId);
    if (p) {
      setSelectedProject(p);
      setSelectedEndpoint(p.endpoints[0] || '/');
      setError('');
    }
  };

  const getFullUrl = () => {
    if (!selectedProject) return '';
    const baseUrl = selectedProject.baseUrl.replace(/\/$/, '');
    const endpoint = selectedEndpoint.startsWith('/') ? selectedEndpoint : `/${selectedEndpoint}`;
    return `${baseUrl}${endpoint}`;
  };

  const cycleViewType = (direction: 'prev' | 'next') => {
    if (selectedSuites.length <= 1) return;
    const currentIdx = selectedSuites.indexOf(viewType);
    if (direction === 'next') {
      setViewType(selectedSuites[(currentIdx + 1) % selectedSuites.length]);
    } else {
      setViewType(selectedSuites[(currentIdx - 1 + selectedSuites.length) % selectedSuites.length]);
    }
  };

  const generateInsights = async () => {
    if (!results) return;
    setIsGeneratingAI(true);
    setAiInsights(null);
    
    try {
      const response = await fetch('/api/ai-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          viewType,
          results,
        }),
      });

      const data = (await response.json()) as { insights?: string; error?: string; details?: string };

      if (!response.ok || !data.insights) {
        const message = data.error || 'Failed to generate AI insights.';
        setError(message);
        return;
      }

      setAiInsights(data.insights);
    } catch (err) {
      console.error(err);
      if (err instanceof Error) {
        setError("Failed to generate AI insights: " + err.message);
      } else {
        setError("Failed to generate AI insights due to an unknown error.");
      }
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const runTest = async () => {
    if (!selectedProject) return;
    setIsTesting(true);
    setResults(null);
    setError('');

    const fullUrl = getFullUrl();

    try {
      const response = await fetch('/api/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: fullUrl,
          auth: selectedProject.auth,
          selectedTypes: selectedSuites,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Testing failed');

      setResults(data);
      const storageKey = `testResults_${selectedProject.id}_${selectedEndpoint}`;
      localStorage.setItem(storageKey, JSON.stringify(data));
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('An unknown error occurred while running tests.');
      }
    } finally {
      setIsTesting(false);
    }
  };

  const previewUrl = getFullUrl();
  const viewLabels: Record<string, string> = { ui: 'UI', functional: 'FNC', load: 'LDT', performance: 'PER' };

  if (projects.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center px-4 animate-in fade-in duration-700">
        <Activity size={64} className="text-slate-700 mb-6" />
        <h2 className="text-3xl font-bold text-white mb-4">No Projects Configured</h2>
        <p className="text-slate-400 max-w-md mx-auto mb-8">
          Please head over to the Settings page to create your first testing project and configure your URLs.
        </p>
        <a href="/settings" className="px-6 py-3 bg-blue-600 hover:bg-blue-500 transition-colors text-white rounded-xl font-medium shadow-lg shadow-blue-500/20">
          Go To Settings
        </a>
      </div>
    );
  }

  return (
    <div className="w-full flex-1 flex flex-col min-h-0 p-3 sm:p-6 lg:p-8 max-w-7xl mx-auto animate-in fade-in overflow-y-auto overflow-x-hidden">
      <header className="shrink-0 flex flex-col bg-slate-900 border border-slate-800 p-4 sm:p-6 rounded-2xl relative z-20 group mb-4 sm:mb-6">
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 group-hover:bg-blue-500/20 transition-colors duration-700" />

        <div className="relative z-10 w-full">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 items-end">
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Select Project</label>
              <CustomSelect
                value={selectedProject?.id || ''}
                onChange={handleProjectSelect}
                options={projects.map(p => ({
                  label: `${p.name} (${p.auth.type !== 'none' ? 'Auth: ' + p.auth.type : 'No Auth'})`,
                  value: p.id
                }))}
                placeholder="Select a project"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Target Endpoint</label>
              <CustomSelect
                value={selectedEndpoint}
                onChange={(val) => {
                  setSelectedEndpoint(val);
                  setError('');
                }}
                options={(selectedProject?.endpoints || []).map((ep) => ({
                  label: ep,
                  value: ep
                }))}
                placeholder="Select an endpoint"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Test Suite</label>
              <MultiSelectSuite
                selected={selectedSuites}
                onChange={(ids) => {
                  setSelectedSuites(ids);
                  setError('');
                }}
              />
            </div>

            <div>
              <button
                onClick={runTest}
                disabled={isTesting}
                className={`w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all duration-300 shadow-xl overflow-hidden group/btn relative ${
                  isTesting
                    ? 'bg-slate-800 text-slate-400 cursor-not-allowed border border-slate-700'
                    : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-[0_0_20px_rgba(59,130,246,0.3)] cursor-pointer transform hover:-translate-y-0.5'
                }`}
              >
                {isTesting && (
                  <div className="absolute inset-0 w-full h-full bg-slate-800">
                    <div className="absolute top-0 left-0 h-full w-1/3 bg-blue-500/20 animate-[skeleton_1.5s_infinite]" />
                  </div>
                )}
                <span className="relative z-10">
                  {isTesting ? <Clock size={20} className="animate-spin" /> : <Play size={20} className="fill-current" />}
                </span>
                <span className="relative z-10">{isTesting ? 'Run Suite' : 'Start Testing'}</span>
              </button>
            </div>
          </div>

          {selectedProject && (
            <div className="mt-4 border-t border-slate-800/50 pt-4">
              <p className="text-slate-400 flex items-center gap-2 text-sm max-w-full overflow-hidden text-ellipsis whitespace-nowrap">
                Executing against: <a href={previewUrl} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline flex items-center gap-1 font-mono truncate">{previewUrl} <ExternalLink size={14} className="shrink-0" /></a>
              </p>
            </div>
          )}
        </div>
      </header>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 min-h-0 pb-4">
        {/* Live Preview */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col min-h-[300px] sm:min-h-[400px] lg:h-full shadow-2xl relative">
          <div className="shrink-0 px-4 py-3 border-b border-slate-800 bg-slate-950/50 flex items-center justify-between z-10 backdrop-blur-md">
            <span className="text-sm font-semibold text-slate-300 flex items-center gap-2">
              <Activity size={16} className="text-blue-400" /> Live Visual Preview
            </span>
            <div className="flex gap-1.5">
              <div className="w-3 h-3 rounded-full bg-red-500/20 border border-red-500/50" />
              <div className="w-3 h-3 rounded-full bg-yellow-500/20 border border-yellow-500/50" />
              <div className="w-3 h-3 rounded-full bg-green-500/20 border border-green-500/50" />
            </div>
          </div>
          <div className="flex-1 min-h-0 bg-slate-900 relative">
            {!selectedProject ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-500 space-y-4 animate-in fade-in">
                <FileWarning size={48} className="opacity-20" />
                <p>Select a project to preview...</p>
              </div>
            ) : (
              <iframe src={previewUrl} className="w-full h-full border-none bg-white" title="Live Preview" loading="lazy" />
            )}
            {isTesting && (
              <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center animate-in fade-in z-20">
                <div className="flex flex-col items-center gap-4">
                  <div className="bg-slate-950/90 py-4 px-8 rounded-full border border-slate-800 flex items-center gap-3 shadow-2xl">
                    <div className="relative flex h-4 w-4">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-4 w-4 bg-blue-500"></span>
                    </div>
                    <span className="text-blue-200 font-medium">
                    {selectedSuites.includes('load') ? 'K6 Load Tests Running...' : 
                     selectedSuites.includes('performance') ? 'Lighthouse Auditing...' : 
                     'Headless Browser Active'}
                  </span>
                </div>
                {selectedSuites.includes('load') && (
                  <div className="bg-slate-950/80 border border-amber-500/20 rounded-xl px-5 py-3 max-w-xs text-center animate-in fade-in slide-in-from-bottom-2 duration-700">
                    <div className="flex items-center justify-center gap-2 mb-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                      <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">Running 5 Scenarios</span>
                      <div className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">Basic Load → Stress → Spike → Soak → API</p>
                    <p className="text-[11px] text-slate-500 mt-1">Estimated time: ~3-4 minutes</p>
                  </div>
                )}
                {selectedSuites.includes('performance') && !selectedSuites.includes('load') && (
                  <div className="bg-slate-950/80 border border-emerald-500/20 rounded-xl px-5 py-3 max-w-xs text-center animate-in fade-in slide-in-from-bottom-2 duration-700">
                    <div className="flex items-center justify-center gap-2 mb-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">Running Lighthouse</span>
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">Evaluating Performance, A11y & SEO</p>
                  </div>
                )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Results Panel */}
        <div className="flex flex-col gap-4 sm:gap-6 min-h-[400px] lg:h-full lg:min-h-0">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden h-full flex flex-col relative">

            <div className="shrink-0 px-4 py-3 border-b border-slate-800 bg-slate-950/50 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <h3 className="text-sm font-bold text-white shrink-0">
                Test Suite Results
              </h3>
              {results && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(() => {
                    const visibleTests = results.tests.filter(t => (t.type || 'ui') === viewType);
                    const passed = visibleTests.filter(t => t.status === 'passed').length;
                    const skipped = visibleTests.filter(t => t.status === 'skipped').length;
                    const failed = visibleTests.filter(t => t.status === 'failed').length;
                    const total = visibleTests.length;
                    const hasMultipleViews = selectedSuites.length > 1;

                    const badgeColors: Record<string, { active: string; inactive: string }> = {
                      ui: { active: 'bg-blue-500/20 text-blue-400 border-blue-500/30', inactive: 'bg-slate-800/50 text-slate-500 border-slate-700 hover:text-blue-400 hover:border-blue-500/30' },
                      functional: { active: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30', inactive: 'bg-slate-800/50 text-slate-500 border-slate-700 hover:text-indigo-400 hover:border-indigo-500/30' },
                      load: { active: 'bg-amber-500/20 text-amber-400 border-amber-500/30', inactive: 'bg-slate-800/50 text-slate-500 border-slate-700 hover:text-amber-400 hover:border-amber-500/30' },
                      performance: { active: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30', inactive: 'bg-slate-800/50 text-slate-500 border-slate-700 hover:text-emerald-400 hover:border-emerald-500/30' },
                    };

                    return (
                      <>
                        {/* Suite type badges — always visible, clickable when multiple */}
                        {selectedSuites.map(suiteId => {
                          const isActive = viewType === suiteId;
                          const colors = badgeColors[suiteId] || badgeColors.ui;
                          return (
                            <button
                              key={suiteId}
                              onClick={() => hasMultipleViews && setViewType(suiteId)}
                              className={`text-[11px] leading-none px-2 py-[3px] rounded-full font-bold border uppercase tracking-wider transition-colors ${
                                isActive ? colors.active : colors.inactive
                              } ${hasMultipleViews ? 'cursor-pointer' : 'cursor-default'}`}
                            >
                              {viewLabels[suiteId]}
                            </button>
                          );
                        })}

                        <span className="text-[11px] leading-none px-2 py-[3px] rounded-full font-bold bg-green-500/10 text-green-400 border border-green-500/20">{passed} Passed</span>
                        <span className="text-[11px] leading-none px-2 py-[3px] rounded-full font-bold bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">{skipped} Skipped</span>
                        <span className="text-[11px] leading-none px-2 py-[3px] rounded-full font-bold bg-red-500/10 text-red-400 border border-red-500/20">{failed} Failed</span>

                        <div className="flex items-center bg-slate-800 border border-slate-700 rounded-full overflow-hidden ml-1">
                          {hasMultipleViews && (
                            <button
                              onClick={() => cycleViewType('prev')}
                              className="px-1 py-[2px] hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
                              title="Previous View"
                            >
                              <ChevronLeft size={12} />
                            </button>
                          )}
                          <span className="text-[11px] leading-none px-2 py-[3px] font-bold text-slate-300 pointer-events-none">{total} Total</span>
                          {hasMultipleViews && (
                            <button
                              onClick={() => cycleViewType('next')}
                              className="px-1 py-[2px] hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
                              title="Next View"
                            >
                              <ChevronRight size={12} />
                            </button>
                          )}
                        </div>

                        {/* Gemini Insights Button */}
                        <button
                          onClick={generateInsights}
                          disabled={isGeneratingAI || visibleTests.length === 0}
                          title="Generate AI Insights"
                          className={`ml-1 flex items-center justify-center w-7 h-7 rounded-full transition-all border shadow-lg ${
                            isGeneratingAI
                              ? 'bg-slate-800 border-slate-700 cursor-not-allowed'
                              : 'bg-gradient-to-r from-blue-600/20 to-purple-600/20 border-blue-500/30 hover:from-blue-500/30 hover:to-purple-500/30'
                          }`}
                        >
                          <Sparkles size={14} className={isGeneratingAI ? "text-purple-500 animate-pulse" : "text-purple-400"} />
                        </button>
                      </>
                    );
                  })()}
                </div>
              )}
            </div>

            <div className="flex-1 p-4 sm:p-6 overflow-y-auto custom-scrollbar relative min-h-0" style={{ WebkitOverflowScrolling: 'touch' }}>
              {results && !isTesting && (
                <div className="mb-8 pt-2">
                  {(() => {
                    const visibleTests = results.tests.filter(t => (t.type || 'ui') === viewType);
                    const passed = visibleTests.filter(t => t.status === 'passed').length;
                    const skipped = visibleTests.filter(t => t.status === 'skipped').length;
                    const failed = visibleTests.filter(t => t.status === 'failed').length;
                    
                    const chartData = [
                      { name: 'Passed', value: passed, color: '#22c55e' }, // green-500
                      { name: 'Skipped', value: skipped, color: '#eab308' }, // yellow-500
                      { name: 'Failed', value: failed, color: '#ef4444' }  // red-500
                    ].filter(d => d.value > 0);

                    if (chartData.length === 0) return null;

                    return (
                      <div className="flex flex-col md:flex-row items-center justify-center gap-8 bg-slate-950/30 rounded-2xl p-6 border border-slate-800/50 shadow-inner">
                        <div className="h-48 w-48 relative shrink-0">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={chartData}
                                cx="50%"
                                cy="50%"
                                innerRadius={60}
                                outerRadius={80}
                                paddingAngle={5}
                                dataKey="value"
                                stroke="none"
                              >
                                {chartData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                              </Pie>
                              <RechartsTooltip 
                                contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: '0.75rem', color: '#f8fafc' }}
                                itemStyle={{ color: '#f8fafc', fontWeight: 600 }}
                              />
                            </PieChart>
                          </ResponsiveContainer>
                          {/* Centered Total Text */}
                          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                            <span className="text-3xl font-black text-white">{visibleTests.length}</span>
                            <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Total</span>
                          </div>
                        </div>
                        
                        {/* Legend */}
                        <div className="flex flex-col gap-3 justify-center">
                           {chartData.map(d => (
                             <div key={d.name} className="flex items-center gap-3 bg-slate-900/50 px-4 py-2 rounded-xl border border-slate-800">
                               <div className="w-3 h-3 rounded-full" style={{ backgroundColor: d.color }} />
                               <span className="text-sm font-medium text-slate-300 w-16">{d.name}</span>
                               <span className="text-sm font-bold text-white bg-slate-800 px-2 py-0.5 rounded-md min-w-[2rem] text-center">{d.value}</span>
                             </div>
                           ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {aiInsights && (
                <div className="mb-8 bg-slate-950/50 border border-purple-500/30 rounded-2xl overflow-hidden shadow-lg animate-in fade-in slide-in-from-top-4">
                  <div className="px-5 py-3 border-b border-purple-500/20 bg-gradient-to-r from-blue-900/20 to-purple-900/20 flex items-center gap-2">
                    <Sparkles size={16} className="text-purple-400" />
                    <h4 className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-400">AI Recommendations</h4>
                  </div>
                  <div className="p-6 text-sm text-slate-300 leading-relaxed [&>h1]:text-xl [&>h1]:font-bold [&>h1]:mb-4 [&>h1]:text-white [&>h2]:text-lg [&>h2]:font-bold [&>h2]:mb-3 [&>h2]:mt-5 [&>h2]:text-slate-200 [&>h3]:text-base [&>h3]:font-bold [&>h3]:mb-2 [&>h3]:mt-4 [&>h3]:text-slate-300 [&>p]:mb-4 [&>ul]:list-disc [&>ul]:pl-5 [&>ul]:mb-4 [&>ol]:list-decimal [&>ol]:pl-5 [&>ol]:mb-4 [&>li]:mb-1 [&>strong]:text-purple-300 [&>code]:bg-slate-800 [&>code]:px-1.5 [&>code]:py-0.5 [&>code]:rounded [&>code]:text-blue-300 [&>code]:font-mono [&>code]:text-xs">
                    <ReactMarkdown>{aiInsights}</ReactMarkdown>
                  </div>
                </div>
              )}

              {!results && !error && !isTesting && (
                <div className="h-full flex flex-col items-center justify-center text-slate-500 space-y-4">
                  <FileWarning size={48} className="opacity-20" />
                  <p>Awaiting test execution on {selectedEndpoint}...</p>
                </div>
              )}

              {isTesting && (
                <div className="flex flex-col items-center justify-center h-full gap-5 animate-in fade-in">
                  {/* Animated spinner */}
                  <div className="relative">
                    <div className="w-12 h-12 rounded-full border-2 border-slate-800" />
                    <div className="absolute inset-0 w-12 h-12 rounded-full border-2 border-transparent border-t-blue-500 animate-spin" />
                    {selectedSuites.includes('load') && (
                      <div className="absolute inset-0 w-12 h-12 rounded-full border-2 border-transparent border-b-amber-400 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '1.5s' }} />
                    )}
                    {selectedSuites.includes('performance') && !selectedSuites.includes('load') && (
                      <div className="absolute inset-0 w-12 h-12 rounded-full border-2 border-transparent border-b-emerald-400 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '1.5s' }} />
                    )}
                  </div>

                  <div className="text-center">
                    <p className="text-sm font-semibold text-slate-300 mb-1">
                      {selectedSuites.includes('load') ? 'Running K6 Load Tests...' : 
                       selectedSuites.includes('performance') ? 'Running Lighthouse...' : 
                       'Running Tests...'}
                    </p>
                    {selectedSuites.includes('load') ? (
                      <div className="space-y-2 mt-3">
                        <p className="text-xs text-slate-500">5 scenarios running sequentially</p>
                        <div className="flex flex-wrap justify-center gap-1.5">
                          {['Basic', 'Stress', 'Spike', 'Soak', 'API'].map((name, i) => (
                            <span key={name} className="text-[10px] px-2 py-1 rounded-md bg-slate-800 border border-slate-700 text-slate-400 font-mono"
                              style={{ animationDelay: `${i * 0.1}s` }}
                            >{name}</span>
                          ))}
                        </div>
                        <p className="text-xs text-amber-400/70 mt-2">⏱ This may take 3-4 minutes. Please wait.</p>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">Analyzing your application...</p>
                    )}
                  </div>

                  {/* Skeleton placeholders below */}
                  <div className="w-full space-y-3 mt-2 opacity-30">
                    {[1, 2, 3].map(i => (
                      <div key={i} className="h-16 bg-slate-800/50 rounded-xl animate-pulse border border-slate-800/50" />
                    ))}
                  </div>
                </div>
              )}

              {error && (
                <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-red-400 flex items-start gap-3">
                  <FileWarning className="shrink-0 mt-0.5" size={20} />
                  <p className="font-medium text-sm leading-relaxed">{error}</p>
                </div>
              )}

              {results && (
                <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">
                  {results.tests
                    .filter(test => (test.type || 'ui') === viewType)
                    .map((test, i) => {
                      const isLoadMetric = test.type === 'load';
                      const isPerfMetric = test.type === 'performance';

                      return (
                        <div key={i} className={`p-5 rounded-xl border transition-all hover:bg-slate-800/30 ${
                          test.status === 'passed' ? 'bg-slate-900/50 border-slate-800 left-border-green' :
                          test.status === 'skipped' ? 'bg-yellow-500/5 border-yellow-500/20 left-border-yellow' :
                          'bg-red-500/5 border-red-500/20 relative overflow-hidden'
                        }`}>
                          {test.status === 'failed' && <div className="absolute left-0 top-0 bottom-0 w-1 bg-red-500/50" />}
                          <div className="flex items-center justify-between mb-2">
                            <span className="font-semibold text-slate-200 flex items-center gap-2">
                              {test.status === 'passed' && <CheckCircle size={18} className="text-green-500" />}
                              {test.status === 'failed' && <XCircle size={18} className="text-red-500" />}
                              {test.status === 'skipped' && <Activity size={18} className="text-yellow-500" />}
                              {isLoadMetric && <Zap size={14} className="text-amber-400" />}
                              {isPerfMetric && <Activity size={14} className="text-emerald-400" />}
                              {test.name}
                            </span>
                            <div className="flex items-center gap-2">
                              {test.status === 'skipped' && <span className="text-[10px] uppercase font-bold tracking-wider text-yellow-500/70 bg-yellow-500/10 px-2 py-0.5 rounded">Skipped</span>}
                              {isLoadMetric && <span className="text-[10px] uppercase font-bold tracking-wider text-amber-500/70 bg-amber-500/10 px-2 py-0.5 rounded">Load</span>}
                              {isPerfMetric && <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-500/70 bg-emerald-500/10 px-2 py-0.5 rounded">Perf</span>}
                              {test.durationMs && <span className="text-xs font-mono text-slate-500 bg-slate-950 px-2.5 py-1 rounded-md border border-slate-800">{test.durationMs}ms</span>}
                            </div>
                          </div>

                          {test.details && (
                            <div className="text-sm mt-3 pl-7">
                              {isLoadMetric ? (
                                <div className="bg-slate-950 px-3 py-2.5 rounded-lg border border-slate-800/80 shadow-inner">
                                  {test.details.split(' | ').map((metric, mi) => (
                                    <span key={mi} className="inline-block text-xs font-mono mr-3 mb-1">
                                      {metric.includes(':') ? (
                                        <>
                                          <span className="text-slate-500">{metric.split(':')[0]}:</span>
                                          <span className="text-slate-300 ml-1">{metric.split(':').slice(1).join(':')}</span>
                                        </>
                                      ) : (
                                        <span className="text-slate-400">{metric}</span>
                                      )}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <code className="bg-slate-950 text-slate-400 px-3 py-2 rounded-lg block overflow-x-auto border border-slate-800/80 font-mono text-xs shadow-inner">
                                  {test.details}
                                </code>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <style>{`
        /* Thinner, elegant scrollbar */
        .custom-scrollbar::-webkit-scrollbar { width: 4px; height: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(51, 65, 85, 0.5); border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(71, 85, 105, 0.8); }
        .custom-scrollbar { scrollbar-width: thin; scrollbar-color: rgba(51, 65, 85, 0.5) transparent; }
        
        @keyframes skeleton {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(300%); }
        }
        .left-border-green { border-left-color: rgba(34, 197, 94, 0.4); border-left-width: 2px; }
        .left-border-yellow { border-left-color: rgba(234, 179, 8, 0.4); border-left-width: 2px; }
      `}
      </style>
    </div>
  );
}
