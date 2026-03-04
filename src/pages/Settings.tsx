import { useState } from 'react';
import { Save, Plus, Trash2, Edit2, Globe, Lock, Code, Cookie, User, CheckCircle2, AlertCircle } from 'lucide-react';
import type { Project, AuthType } from '../types';

export default function Settings() {
  const [projects, setProjects] = useState<Project[]>(() => {
    if (typeof window === 'undefined') return [];
    const saved = localStorage.getItem('projects');
    if (!saved) return [];
    try {
      return JSON.parse(saved) as Project[];
    } catch (error) {
      console.error('Failed to parse projects from localStorage', error);
      return [];
    }
  });
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    window.clearTimeout((showToast as any)._timeoutId);
    (showToast as any)._timeoutId = window.setTimeout(() => {
      setToast(null);
    }, 3000);
  };

  const saveProjects = (newProjects: Project[]) => {
    setProjects(newProjects);

    // Persist only non-sensitive project data to localStorage.
    // Auth secrets (credentials, tokens, cookie values) stay in memory only.
    try {
      const sanitizedForStorage = newProjects.map((project) => ({
        ...project,
        auth: {
          type: project.auth.type,
        },
      }));

      localStorage.setItem('projects', JSON.stringify(sanitizedForStorage));
    } catch (error) {
      console.error('Failed to persist projects to localStorage', error);
      showToast('error', 'Failed to save projects to browser storage.');
    }
  };

  const handleCreateNew = () => {
    setEditingProject({
      id: crypto.randomUUID(),
      name: 'New Project',
      baseUrl: 'https://',
      endpoints: ['/'],
      auth: { type: 'none' }
    });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProject) return;
    
    const existingIndex = projects.findIndex(p => p.id === editingProject.id);
    const newProjects = [...projects];
    if (existingIndex >= 0) {
      newProjects[existingIndex] = editingProject;
    } else {
      newProjects.push(editingProject);
    }
    
    saveProjects(newProjects);
    setIsSaved(true);
    showToast('success', 'Project configuration saved.');
    setTimeout(() => setIsSaved(false), 2000);
    setEditingProject(null);
  };

  const handleDeleteRequest = (project: Project) => {
    setDeleteTarget(project);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const newProjects = projects.filter((p) => p.id !== deleteTarget.id);
    saveProjects(newProjects);
    showToast('success', `Deleted project "${deleteTarget.name}".`);
    setDeleteTarget(null);
  };

  const handleCancelDelete = () => {
    setDeleteTarget(null);
  };

  const addEndpoint = () => {
    if (editingProject) {
      setEditingProject({ ...editingProject, endpoints: [...editingProject.endpoints, '/new-path'] });
    }
  };

  const updateEndpoint = (index: number, val: string) => {
    if (!editingProject) return;
    const newEndpoints = [...editingProject.endpoints];
    newEndpoints[index] = val;
    setEditingProject({ ...editingProject, endpoints: newEndpoints });
  };

  const removeEndpoint = (index: number) => {
    if (!editingProject) return;
    const newEndpoints = editingProject.endpoints.filter((_, i) => i !== index);
    setEditingProject({ ...editingProject, endpoints: newEndpoints });
  };

  return (
    <div className="max-w-7xl mx-auto py-6 sm:py-12 px-3 sm:px-6 lg:px-8 animate-in fade-in slide-in-from-bottom-8 duration-700 pb-8">
      <div className="mb-6 sm:mb-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">Projects</h1>
          {!editingProject && (
            <button
              onClick={handleCreateNew}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-5 py-2.5 rounded-xl font-medium transition-colors shadow-lg shadow-blue-500/20 shrink-0"
            >
              <Plus size={20} /> Create Project
            </button>
          )}
        </div>
        <p className="text-slate-400 text-lg mt-2">Configure your testing environments and authentication.</p>
      </div>

      {!editingProject ? (
        <div className="bg-slate-900/40 border border-slate-800/50 rounded-3xl p-6 h-[60vh] overflow-y-auto custom-scrollbar">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projects.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl px-6 py-4 h-[8.75rem] flex flex-col justify-center hover:border-slate-700 transition-colors shadow-lg col-span-full md:col-span-1 max-w-md">
                <p className="text-slate-400 mb-3 text-base">No projects configured yet.</p>
                <button
                  type="button"
                  onClick={handleCreateNew}
                  className="text-blue-400 hover:text-blue-300 font-medium inline-flex items-center gap-1.5 w-fit"
                >
                  Get started by creating one
                  <span aria-hidden>→</span>
                </button>
              </div>
            ) : (
              projects.map(p => (
                <div key={p.id} className="bg-slate-900 border border-slate-800 rounded-2xl px-6 py-4 h-[8.75rem] hover:border-slate-700 transition-colors shadow-lg group relative flex flex-col justify-between overflow-hidden">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xl font-bold text-slate-100 line-clamp-1">{p.name}</h3>
                    <div className="flex gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity bg-slate-900/80 backdrop-blur-sm rounded-lg p-1 border border-slate-800 shrink-0">
                      <button onClick={() => setEditingProject(p)} className="p-1.5 text-slate-400 hover:text-blue-400 hover:bg-slate-800 rounded-md transition-colors"><Edit2 size={16} /></button>
                      <button onClick={() => handleDeleteRequest(p)} className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-md transition-colors"><Trash2 size={16} /></button>
                    </div>
                  </div>
                  <div className="flex items-center gap-6 text-sm text-slate-400 flex-wrap">
                    <p className="flex items-center gap-2 truncate max-w-[250px]" title={p.baseUrl}><Globe size={14} className="text-slate-500 shrink-0"/> {p.baseUrl}</p>
                    <p className="flex items-center gap-2 shrink-0"><Lock size={14} className="text-slate-500 shrink-0"/> Auth: <span className="uppercase text-[10px] font-bold tracking-wider px-1.5 py-0.5 bg-slate-800 rounded">{p.auth.type}</span></p>
                    <p className="flex items-center gap-2 shrink-0"><Code size={14} className="text-slate-500 shrink-0"/> {p.endpoints.length} Endpoint{p.endpoints.length !== 1 ? 's' : ''}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-4 sm:p-8 overflow-y-auto max-h-[80vh] mb-8" style={{ WebkitOverflowScrolling: 'touch' }}>
           <div className="flex justify-between items-center mb-6">
             <h2 className="text-2xl font-bold text-white">Edit Project Details</h2>
             <button onClick={() => setEditingProject(null)} className="text-slate-400 hover:text-white px-4 py-2 rounded-lg hover:bg-slate-800 transition-colors font-medium">Cancel</button>
           </div>
           
           <form onSubmit={handleSaveEdit} className="space-y-8">
             <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
               <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Project Name</label>
                  <input type="text" required value={editingProject.name} onChange={e => setEditingProject({...editingProject, name: e.target.value})} className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all placeholder-slate-600" placeholder="e.g. Production App" />
               </div>
               <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Base URL</label>
                  <input type="url" required value={editingProject.baseUrl} onChange={e => setEditingProject({...editingProject, baseUrl: e.target.value})} className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all placeholder-slate-600" placeholder="https://example.com" />
               </div>
             </div>

             <div className="border-t border-slate-800 pt-6">
                <div className="flex justify-between items-center mb-4">
                  <label className="block text-sm font-medium text-slate-300">Test Endpoints</label>
                  <button type="button" onClick={addEndpoint} className="text-xs flex items-center gap-1 text-blue-400 hover:text-blue-300"><Plus size={14}/> Add Endpoint</button>
                </div>
                <div className="space-y-3">
                  {editingProject.endpoints.map((ep, idx) => (
                    <div key={idx} className="flex flex-col sm:flex-row gap-2 sm:gap-3">
                      <span className="flex items-center justify-center bg-slate-800 text-slate-400 px-4 py-2 rounded-xl border border-slate-700 text-sm overflow-hidden text-ellipsis whitespace-nowrap sm:max-w-[200px]">{editingProject.baseUrl}</span>
                      <input type="text" value={ep} onChange={e => updateEndpoint(idx, e.target.value)} className="flex-1 px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none font-mono text-sm" placeholder="/login" />
                      {editingProject.endpoints.length > 1 && (
                         <button type="button" onClick={() => removeEndpoint(idx)} className="p-3 text-slate-500 hover:text-red-400 bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors"><Trash2 size={18}/></button>
                      )}
                    </div>
                  ))}
                </div>
             </div>

             <div className="border-t border-slate-800 pt-6">
                <label className="block text-sm font-medium text-slate-300 mb-4">Authentication Configuration</label>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                  {(['none', 'credentials', 'token', 'cookie'] as AuthType[]).map(type => (
                    <button type="button" key={type} onClick={() => setEditingProject({...editingProject, auth: { ...editingProject.auth, type, data: {} }})} className={`p-4 rounded-xl border flex justify-center items-center gap-2 capitalize font-medium transition-all ${editingProject.auth.type === type ? 'bg-blue-500/10 border-blue-500 text-blue-400 shadow-[0_0_15px_rgba(59,130,246,0.15)]' : 'bg-slate-900 border-slate-700 text-slate-400 hover:bg-slate-800'}`}>
                      {type === 'none' && <Globe size={18}/>}
                      {type === 'credentials' && <User size={18}/>}
                      {type === 'token' && <Lock size={18}/>}
                      {type === 'cookie' && <Cookie size={18}/>}
                      {type}
                    </button>
                  ))}
                </div>

                {editingProject.auth.type === 'credentials' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-950/50 p-6 rounded-xl border border-slate-800">
                     <div>
                       <label className="block text-xs font-medium text-slate-400 mb-2 uppercase tracking-wider">Username / Email Selector</label>
                       <input type="text" value={editingProject.auth.data?.username || ''} onChange={e => setEditingProject({...editingProject, auth: {...editingProject.auth, data: {...editingProject.auth.data, username: e.target.value}}})} className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-sm outline-none focus:border-blue-500" placeholder="user@example.com" />
                     </div>
                     <div>
                       <label className="block text-xs font-medium text-slate-400 mb-2 uppercase tracking-wider">Password</label>
                       <input type="password" value={editingProject.auth.data?.password || ''} onChange={e => setEditingProject({...editingProject, auth: {...editingProject.auth, data: {...editingProject.auth.data, password: e.target.value}}})} className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-sm outline-none focus:border-blue-500" placeholder="••••••••" />
                     </div>
                  </div>
                )}

                {editingProject.auth.type === 'token' && (
                  <div className="bg-slate-950/50 p-6 rounded-xl border border-slate-800">
                     <label className="block text-xs font-medium text-slate-400 mb-2 uppercase tracking-wider">Bearer Token / JWT Key</label>
                     <input type="text" value={editingProject.auth.data?.token || ''} onChange={e => setEditingProject({...editingProject, auth: {...editingProject.auth, data: {...editingProject.auth.data, token: e.target.value}}})} className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-sm outline-none focus:border-blue-500 font-mono" placeholder="eyJhbGciOiJIUzI1NiIsIn..." />
                     <p className="mt-2 text-xs text-slate-500">Will be injected as <code>Authorization: Bearer [token]</code></p>
                  </div>
                )}

                {editingProject.auth.type === 'cookie' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-950/50 p-6 rounded-xl border border-slate-800">
                     <div>
                       <label className="block text-xs font-medium text-slate-400 mb-2 uppercase tracking-wider">Cookie Name</label>
                       <input type="text" value={editingProject.auth.data?.cookieName || ''} onChange={e => setEditingProject({...editingProject, auth: {...editingProject.auth, data: {...editingProject.auth.data, cookieName: e.target.value}}})} className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-sm outline-none focus:border-blue-500 font-mono" placeholder="session_id" />
                     </div>
                     <div>
                       <label className="block text-xs font-medium text-slate-400 mb-2 uppercase tracking-wider">Cookie Value</label>
                       <input type="text" value={editingProject.auth.data?.cookieValue || ''} onChange={e => setEditingProject({...editingProject, auth: {...editingProject.auth, data: {...editingProject.auth.data, cookieValue: e.target.value}}})} className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-sm outline-none focus:border-blue-500 font-mono" placeholder="v2.local.abc123def456" />
                     </div>
                  </div>
                )}
             </div>

             <div className="flex justify-end pt-6 border-t border-slate-800">
               <button type="submit" className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-8 py-3.5 rounded-xl font-bold transition-all shadow-lg shadow-blue-500/20 active:scale-95">
                 {isSaved ? <CheckCircle2 size={20} className="text-green-300" /> : <Save size={20} />} 
                 {isSaved ? 'Configuration Saved' : 'Save Project Configuration'}
               </button>
             </div>
           </form>
        </div>
      )}
      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl max-w-md w-full mx-4 p-6">
            <h3 className="text-lg font-bold text-white mb-2">Delete project?</h3>
            <p className="text-sm text-slate-400 mb-4">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-slate-100">"{deleteTarget.name}"</span>? This
              will remove its configuration from this browser.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={handleCancelDelete}
                className="px-4 py-2 rounded-xl text-sm font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-600 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-500 text-white border border-red-500 transition-colors shadow-lg shadow-red-500/20"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast notifications */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50">
          <div
            className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl border text-sm ${
              toast.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                : 'bg-red-500/10 border-red-500/40 text-red-200'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 size={18} className="shrink-0" />
            ) : (
              <AlertCircle size={18} className="shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}
