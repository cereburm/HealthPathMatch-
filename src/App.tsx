import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  BriefcaseBusiness,
  ClipboardList,
  HeartPulse,
  Network,
} from 'lucide-react';
import RabiamApp from './RabiamApp';
import PathMatchApp from './pathmatch/App';
import RequestsPortal from './requests/RequestsPortal';
import UnitComparisonModule from './unit-analysis/UnitComparisonModule';

type ModuleKey = 'health' | 'pathmatch' | 'requests' | 'unit-analysis';

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleKey>('health');

  return (
    <div className="min-h-screen bg-slate-950">
      <div className="fixed inset-x-0 top-0 z-[100] h-12 border-b border-slate-700 bg-slate-950/95 px-3 sm:px-5 flex items-center justify-between gap-2 shadow-lg backdrop-blur">
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center text-white shrink-0">
            <Network className="h-4 w-4" />
          </div>
          <span className="text-sm font-black tracking-[0.06em] text-white">HealthPathMatch</span>
          <span className="hidden xl:inline text-[10px] text-slate-400 border-l border-slate-700 pl-2 ml-1">
            Bütünleşik Yetenek Platformu
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-slate-900 p-1 border border-slate-700 overflow-x-auto max-w-full">
          <button
            onClick={() => setActiveModule('health')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-[11px] font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeModule === 'health'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <HeartPulse className="h-3.5 w-3.5" />
            <span>HEALTH</span>
            <span className="hidden xl:inline opacity-75">· Yetkinlik Yönetimi</span>
          </button>
          <button
            onClick={() => setActiveModule('pathmatch')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-[11px] font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeModule === 'pathmatch'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <BriefcaseBusiness className="h-3.5 w-3.5" />
            <span>PATHMATCH</span>
            <span className="hidden xl:inline opacity-75">· Kariyer & İç Mobilite</span>
          </button>
          <button
            onClick={() => setActiveModule('requests')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-[11px] font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeModule === 'requests'
                ? 'bg-cyan-600 text-white shadow'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            <span>Talepler</span>
            <span className="hidden 2xl:inline opacity-75">· Birim & Yönetim</span>
          </button>
          <button
            onClick={() => setActiveModule('unit-analysis')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-[11px] font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeModule === 'unit-analysis'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Birim Analizi</span>
            <span className="hidden 2xl:inline opacity-75">· Kadro & İhtiyaç</span>
          </button>
        </div>
        <div className="hidden md:flex items-center gap-1 text-[10px] text-slate-500 shrink-0">
          <Activity className="h-3 w-3 text-emerald-400" />
          <span>Tek platform</span>
        </div>
      </div>

      <div className="pt-12">
        {activeModule === 'health' ? (
          <RabiamApp />
        ) : activeModule === 'pathmatch' ? (
          <PathMatchApp />
        ) : activeModule === 'requests' ? (
          <RequestsPortal />
        ) : (
          <UnitComparisonModule />
        )}
      </div>
    </div>
  );
}
