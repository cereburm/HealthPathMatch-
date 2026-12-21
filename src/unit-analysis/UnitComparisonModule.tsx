import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  HeartPulse,
  Info,
  Loader2,
  LogIn,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { RequestAuthProvider, useRequestAuth } from '../requests/RequestAuthContext';
import { RequestErrorBoundary } from '../requests/components/RequestErrorBoundary';
import { listAllRequests, listMyRequests } from '../requests/requestService';
import { RequestStatus, STATUS_META, UnitRequest } from '../requests/types';
import {
  computeUnitAnalysis,
  loadUnifiedWorkforceData,
  LoadedRawDatasets,
  readSavedUnitTargets,
  saveUnitTarget,
} from './dataAggregator';
import {
  exportAllUnitsExcel,
  exportAllUnitsPdf,
  exportSingleUnitExcel,
  exportSingleUnitPdf,
} from './exportService';
import { UnitAnalysisCharts } from './components/UnitAnalysisCharts';
import { UnitDetailDrawer } from './components/UnitDetailDrawer';
import {
  AiUnitAnalysisResponse,
  DatePreset,
  ModuleFilter,
  PROFESSION_GROUPS,
  ProfessionGroup,
  RequestsCoverageStatus,
  UnitAnalysisFilters,
  UnitMetrics,
  UnitStatusFilter,
  UnitTargetMap,
} from './types';

type SortField =
  | 'unitName'
  | 'currentCount'
  | 'neededCount'
  | 'staffGap'
  | 'deficitCount'
  | 'surplusCount'
  | 'openPositionsCount'
  | 'totalRequestsCount'
  | 'activeRequestsCount'
  | 'completedRequestsCount';

const DEFAULT_FILTERS: UnitAnalysisFilters = {
  module: 'ALL',
  unitName: 'ALL',
  professionGroup: 'ALL',
  requestStatus: 'ALL',
  datePreset: 'ALL',
  customStartDate: '',
  customEndDate: '',
};

const REQUEST_STATUS_OPTIONS: Array<{ value: 'ALL' | RequestStatus; label: string }> = [
  { value: 'ALL', label: 'Tüm Durumlar' },
  { value: 'new', label: `1. ${STATUS_META.new.label}` },
  { value: 'in_review', label: `2. ${STATUS_META.in_review.label}` },
  { value: 'in_progress', label: `3. ${STATUS_META.in_progress.label}` },
  { value: 'awaiting_info', label: `4. ${STATUS_META.awaiting_info.label}` },
  { value: 'completed', label: `5. ${STATUS_META.completed.label}` },
];

const DATE_PRESET_OPTIONS: Array<{ value: DatePreset; label: string }> = [
  { value: 'ALL', label: 'Tüm Dönemler' },
  { value: '30D', label: 'Son 30 Gün' },
  { value: '90D', label: 'Son 90 Gün' },
  { value: '6M', label: 'Son 6 Ay' },
  { value: 'CUSTOM', label: 'Özel Tarih Aralığı' },
];

const UnitComparisonInner: React.FC = () => {
  const { user, isAdmin, authReady, signingIn, signInWithGoogle } = useRequestAuth();

  const [rawData, setRawData] = useState<LoadedRawDatasets>({
    employees: [],
    positions: [],
    mobility: [],
    healthSource: 'api',
    pathmatchSource: 'seed',
  });
  const [requests, setRequests] = useState<UnitRequest[]>([]);
  const [requestsCoverage, setRequestsCoverage] =
    useState<RequestsCoverageStatus>('unauthenticated');
  const [loadingData, setLoadingData] = useState(true);
  const [unitTargets, setUnitTargets] = useState<UnitTargetMap>(() => readSavedUnitTargets());

  // Filters & table state
  const [filters, setFilters] = useState<UnitAnalysisFilters>(DEFAULT_FILTERS);
  const [statusTab, setStatusTab] = useState<UnitStatusFilter>('ALL');
  const [sortField, setSortField] = useState<SortField>('staffGap');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedUnitName, setSelectedUnitName] = useState<string | null>(null);
  const [showMissingNotes, setShowMissingNotes] = useState(true);

  // Smart AI Analysis state
  const [aiReport, setAiReport] = useState<AiUnitAnalysisResponse | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const loadAllSources = useCallback(async () => {
    setLoadingData(true);
    try {
      const unified = await loadUnifiedWorkforceData();
      setRawData(unified);

      if (!authReady) return;
      if (!user) {
        setRequests([]);
        setRequestsCoverage('unauthenticated');
        return;
      }

      try {
        if (isAdmin) {
          const allReqs = await listAllRequests();
          setRequests(allReqs);
          setRequestsCoverage('admin_all');
        } else {
          const ownReqs = await listMyRequests(user.uid);
          setRequests(ownReqs);
          setRequestsCoverage('unit_own');
        }
      } catch (err) {
        console.error('[HealthPathMatch] Birim analizi talep çekme hatası:', err);
        setRequests([]);
        setRequestsCoverage('error');
      }
    } finally {
      setLoadingData(false);
    }
  }, [authReady, user, isAdmin]);

  useEffect(() => {
    if (authReady) {
      void loadAllSources();
    }
  }, [authReady, loadAllSources]);

  // Compute live comparative metrics
  const { units, summary, allUnitNames } = useMemo(
    () =>
      computeUnitAnalysis({
        employees: rawData.employees,
        positions: rawData.positions,
        requests,
        mobility: rawData.mobility,
        unitTargets,
        filters,
        requestsCoverage,
      }),
    [rawData, requests, unitTargets, filters, requestsCoverage]
  );

  const filteredRequestsForExport = useMemo(() => {
    return units.flatMap((u) => u.requests);
  }, [units]);

  // Table status filter & sort
  const tableUnits = useMemo(() => {
    const base =
      statusTab === 'ALL' ? units : units.filter((u) => u.gapStatus === statusTab);
    return [...base].sort((a, b) => {
      if (sortField === 'unitName') {
        return sortDir === 'asc'
          ? a.unitName.localeCompare(b.unitName, 'tr')
          : b.unitName.localeCompare(a.unitName, 'tr');
      }
      const diff = (a[sortField] as number) - (b[sortField] as number);
      if (diff !== 0) return sortDir === 'asc' ? diff : -diff;
      return a.unitName.localeCompare(b.unitName, 'tr');
    });
  }, [units, statusTab, sortField, sortDir]);

  const selectedUnit = useMemo(
    () => (selectedUnitName ? units.find((u) => u.unitName === selectedUnitName) || null : null),
    [units, selectedUnitName]
  );

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir(field === 'unitName' ? 'asc' : 'desc');
    }
  };

  const handleSaveTarget = (unitName: string, target: number | null) => {
    const updated = saveUnitTarget(unitName, target);
    setUnitTargets(updated);
    setAiReport(null);
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setStatusTab('ALL');
  };

  const hasActiveFilters =
    filters.module !== 'ALL' ||
    filters.unitName !== 'ALL' ||
    filters.professionGroup !== 'ALL' ||
    filters.requestStatus !== 'ALL' ||
    filters.datePreset !== 'ALL';

  // Run server-side Gemini analysis over real filtered metrics
  const runAiAnalysis = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const response = await fetch('/api/ai/unit-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filters,
          summary,
          units: units.map((u) => ({
            unitName: u.unitName,
            primaryModule: u.primaryModule,
            currentCount: u.currentCount,
            neededCount: u.neededCount,
            targetSource: u.targetSource,
            staffGap: u.staffGap,
            deficitCount: u.deficitCount,
            surplusCount: u.surplusCount,
            openPositionsCount: u.openPositionsCount,
            totalRequestsCount: u.totalRequestsCount,
            activeRequestsCount: u.activeRequestsCount,
            newRequestsCount: u.newRequestsCount,
            inReviewRequestsCount: u.inReviewRequestsCount,
            inProgressRequestsCount: u.inProgressRequestsCount,
            awaitingInfoRequestsCount: u.awaitingInfoRequestsCount,
            completedRequestsCount: u.completedRequestsCount,
            archivedRequestsCount: u.archivedRequestsCount,
            activeRequestedHeadcount: u.activeRequestedHeadcount,
            mobilityInCount: u.mobilityInCount,
            mobilityOutCount: u.mobilityOutCount,
            missingDataFlags: u.missingDataFlags,
          })),
          mobility: rawData.mobility,
          missingDataNotes: summary.globalMissingDataNotes,
        }),
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error || 'Yapay zeka analizi oluşturulamadı.');
      }
      setAiReport(payload as AiUnitAnalysisResponse);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Yapay zeka analizi sırasında beklenmeyen bir hata oluştu.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3 h-3 opacity-40" />;
    }
    return sortDir === 'desc' ? (
      <ArrowDown className="w-3 h-3 text-cyan-300" />
    ) : (
      <ArrowUp className="w-3 h-3 text-cyan-300" />
    );
  };

  return (
    <div className="min-h-[calc(100vh-3rem)] bg-slate-50 text-slate-900">
      {/* Top Corporate Header */}
      <div className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-cyan-300 mb-1">
                <span className="inline-flex items-center gap-1">
                  <BarChart3 className="w-3.5 h-3.5" />
                  Birim Karşılaştırması ve Personel İhtiyaç Analizi
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-300">HEALTH & PATHMATCH</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                Kurumsal Kadro ve Birim İhtiyaç Paneli
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-3xl">
                Tüm birimlerin mevcut tekil personel sayılarını, açık pozisyonlarını ve gerçek talep kayıtlarını
                tek ekranda karşılaştırın. İhtiyaç formülü: <strong>İhtiyaç Duyulan − Mevcut</strong>;
                negatif sonuçlar fazla personel olarak ayrı raporlanır.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {requestsCoverage === 'unauthenticated' ? (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  disabled={signingIn}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white px-3 py-2 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{signingIn ? 'Giriş...' : 'Talep Verisi İçin Giriş'}</span>
                </button>
              ) : requestsCoverage === 'admin_all' ? (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 px-2.5 py-1.5 text-[11px] font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Tüm Talepler Dahil</span>
                </span>
              ) : requestsCoverage === 'unit_own' ? (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-200 px-2.5 py-1.5 text-[11px] font-bold">
                  <Info className="w-3.5 h-3.5" />
                  <span>Kendi Talepleriniz</span>
                </span>
              ) : null}

              <button
                type="button"
                onClick={() => void loadAllSources()}
                disabled={loadingData}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3 py-2 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                <span>Yenile</span>
              </button>

              <button
                type="button"
                onClick={() => exportAllUnitsPdf(units, summary, filters, aiReport)}
                disabled={units.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-900 px-3 py-2 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5 text-rose-600" />
                <span>Toplu PDF</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  exportAllUnitsExcel(units, summary, filters, aiReport, filteredRequestsForExport)
                }
                disabled={units.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Toplu Excel</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* 5 Filter Controls Bar */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-blue-600" />
              Analiz Filtreleri
            </h2>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Filtreleri Temizle
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* 1. Birim Seçimi */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Birim
              </label>
              <select
                value={filters.unitName}
                onChange={(e) => setFilters((f) => ({ ...f, unitName: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="ALL">Tüm Birimler ({allUnitNames.length})</option>
                {allUnitNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Modül (HEALTH / PATHMATCH) */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Modül
              </label>
              <select
                value={filters.module}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, module: e.target.value as ModuleFilter }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="ALL">Tümü (HEALTH + PATHMATCH)</option>
                <option value="HEALTH">HEALTH</option>
                <option value="PATHMATCH">PATHMATCH</option>
              </select>
            </div>

            {/* 3. Meslek Grubu */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Meslek Grubu
              </label>
              <select
                value={filters.professionGroup}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    professionGroup: e.target.value as ProfessionGroup,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="ALL">Tüm Meslek Grupları</option>
                {PROFESSION_GROUPS.map((grp) => (
                  <option key={grp} value={grp}>
                    {grp}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. Talep Durumu */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Talep Durumu
              </label>
              <select
                value={filters.requestStatus}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    requestStatus: e.target.value as 'ALL' | RequestStatus,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                {REQUEST_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* 5. Tarih Aralığı */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Tarih Aralığı
              </label>
              <select
                value={filters.datePreset}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, datePreset: e.target.value as DatePreset }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                {DATE_PRESET_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filters.datePreset === 'CUSTOM' && (
            <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600">Başlangıç:</label>
                <input
                  type="date"
                  value={filters.customStartDate}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, customStartDate: e.target.value }))
                  }
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600">Bitiş:</label>
                <input
                  type="date"
                  value={filters.customEndDate}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, customEndDate: e.target.value }))
                  }
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                />
              </div>
            </div>
          )}
        </section>

        {/* Institution-Wide KPI Summary Strip */}
        <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-bold uppercase tracking-wide">Mevcut Personel</span>
              <Users className="w-4 h-4 text-slate-400" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-1.5">
              {summary.totalCurrentStaff}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {summary.totalUnits} birim · Tekil sayım
            </div>
          </div>

          <div className="rounded-xl border border-blue-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-blue-700">
              <span className="text-[11px] font-bold uppercase tracking-wide">İhtiyaç Duyulan</span>
              <Building2 className="w-4 h-4 text-blue-500" />
            </div>
            <div className="text-2xl font-black text-blue-700 mt-1.5">
              {summary.totalNeededStaff}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Net fark: {summary.totalNetGap > 0 ? `+${summary.totalNetGap}` : summary.totalNetGap}
            </div>
          </div>

          <div className="rounded-xl border border-rose-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-rose-700">
              <span className="text-[11px] font-bold uppercase tracking-wide">Eksik Personel</span>
              <TrendingDown className="w-4 h-4 text-rose-500" />
            </div>
            <div className="text-2xl font-black text-rose-700 mt-1.5">
              {summary.totalDeficit}
            </div>
            <div className="text-[11px] text-rose-600/90 mt-1 font-medium">
              {summary.deficitUnitsCount} birimde açık var
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-emerald-700">
              <span className="text-[11px] font-bold uppercase tracking-wide">Fazla Personel</span>
              <TrendingUp className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="text-2xl font-black text-emerald-700 mt-1.5">
              {summary.totalSurplus}
            </div>
            <div className="text-[11px] text-emerald-600/90 mt-1 font-medium">
              {summary.surplusUnitsCount} birimde kadro fazlası
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-600">
              <span className="text-[11px] font-bold uppercase tracking-wide">Karşılanan Birim</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-1.5">
              {summary.balancedUnitsCount + summary.surplusUnitsCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {summary.balancedUnitsCount} dengede · {summary.surplusUnitsCount} fazla
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-amber-700">
              <span className="text-[11px] font-bold uppercase tracking-wide">Açık Poz. / Talep</span>
              <AlertTriangle className="w-4 h-4 text-amber-500" />
            </div>
            <div className="text-2xl font-black text-amber-700 mt-1.5">
              {summary.totalOpenPositions}
              <span className="text-sm font-bold text-slate-400 mx-1">/</span>
              <span className="text-cyan-700">{summary.totalRequests}</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {summary.totalActiveRequests} aktif · {summary.totalCompletedRequests} tamamlanan
            </div>
          </div>
        </section>

        {/* Transparent Data Coverage / Missing Data Notice */}
        {summary.globalMissingDataNotes.length > 0 && (
          <section className="rounded-xl border border-amber-200 bg-amber-50/90">
            <button
              type="button"
              onClick={() => setShowMissingNotes((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Veri Kapsamı ve Eksik Veri Bildirimleri ({summary.globalMissingDataNotes.length})
                </span>
              </div>
              {showMissingNotes ? (
                <ChevronUp className="w-4 h-4 text-amber-700" />
              ) : (
                <ChevronDown className="w-4 h-4 text-amber-700" />
              )}
            </button>
            {showMissingNotes && (
              <div className="px-4 pb-3.5 pt-0.5 border-t border-amber-200/70">
                <ul className="list-disc pl-5 space-y-1 text-xs text-amber-900/90">
                  {summary.globalMissingDataNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* Loading Overlay or Charts */}
        {loadingData ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
            <p className="text-xs font-semibold text-slate-600">
              Gerçek birim, personel ve talep kayıtları yükleniyor...
            </p>
          </div>
        ) : (
          <UnitAnalysisCharts
            units={units}
            summary={summary}
            onSelectUnit={(u) => setSelectedUnitName(u.unitName)}
          />
        )}

        {/* Smart AI Analysis Section (Gemini server-side) */}
        <section className="rounded-xl border border-indigo-200 bg-white shadow-xs overflow-hidden">
          <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
                <Sparkles className="w-4 h-4" />
                <span>Akıllı Birim ve Personel İhtiyaç Analizi</span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Yalnızca kayıtlı gerçek verileri analiz eder; tahmin üretmez, eksik verileri açıkça raporlar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void runAiAnalysis()}
              disabled={aiLoading || loadingData || units.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 px-4 py-2 text-xs font-black transition-colors cursor-pointer disabled:opacity-50 shrink-0"
            >
              {aiLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Analiz Oluşturuluyor...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{aiReport ? 'Analizi Yenile' : 'Akıllı Analiz Çalıştır'}</span>
                </>
              )}
            </button>
          </div>

          <div className="p-5">
            {aiError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Analiz oluşturulamadı</div>
                  <div className="mt-0.5">{aiError}</div>
                </div>
              </div>
            )}

            {!aiError && !aiReport && !aiLoading && (
              <div className="text-center py-6 text-slate-500">
                <p className="text-xs font-semibold text-slate-700">
                  Mevcut filtrelerle kayıtlı {summary.totalUnits} birim ve {summary.totalCurrentStaff}{' '}
                  tekil personel için karşılaştırmalı yönetici değerlendirmesi oluşturabilirsiniz.
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Üstteki <strong>Akıllı Analiz Çalıştır</strong> düğmesine tıklayın.
                </p>
              </div>
            )}

            {aiReport && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase text-slate-500">
                      Veri Yeterliliği:
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                        aiReport.dataSufficiency === 'Yeterli'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : aiReport.dataSufficiency === 'Kısmi'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {aiReport.dataSufficiency}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Oluşturulma:{' '}
                    {new Date(aiReport.generatedAt).toLocaleString('tr-TR', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-200 p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                    Yönetici Özeti
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed">
                    {aiReport.executiveSummary}
                  </p>
                </div>

                {aiReport.priorityUnits.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 mb-2">
                      Öncelikli Değerlendirilmesi Önerilen Birimler
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {aiReport.priorityUnits.map((p, idx) => (
                        <div
                          key={`${p.unitName}-${idx}`}
                          className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {p.unitName}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${
                                p.priorityLevel === 'Kritik'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : p.priorityLevel === 'Yüksek'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-blue-50 text-blue-700 border-blue-200'
                              }`}
                            >
                              {p.priorityLevel}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 leading-snug">{p.reason}</p>
                          <p className="text-[11px] text-blue-800 font-medium leading-snug pt-1 border-t border-slate-100">
                            Öneri: {p.recommendedAction}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-slate-200 p-3.5">
                    <div className="text-xs font-bold text-slate-900 mb-1.5">
                      Karşılaştırmalı Bulgular
                    </div>
                    {aiReport.comparativeInsights.length > 0 ? (
                      <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
                        {aiReport.comparativeInsights.map((ins, i) => (
                          <li key={i}>{ins}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-500">Ek bulgu belirtilmedi.</p>
                    )}
                  </div>

                  <div className="rounded-lg border border-slate-200 p-3.5">
                    <div className="text-xs font-bold text-slate-900 mb-1.5">
                      Geçmiş Dönem Karşılaştırması
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {aiReport.historicalComparison}
                    </p>
                  </div>
                </div>

                {aiReport.missingDataNotices.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5">
                    <div className="text-xs font-bold text-amber-900 mb-1">
                      Analizde Tespit Edilen Eksik Veriler
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-amber-900/90">
                      {aiReport.missingDataNotices.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Full Comparative Table */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Birim Karşılaştırma Tablosu ({tableUnits.length})
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Birime tıklayarak detay raporu, personel listesi ve resmi norm kadro hedefini açabilirsiniz.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'ALL', label: `Tümü (${units.length})` },
                  { id: 'deficit', label: `Açığı Olan (${summary.deficitUnitsCount})` },
                  { id: 'balanced', label: `Karşılanan (${summary.balancedUnitsCount})` },
                  { id: 'surplus', label: `Fazla (${summary.surplusUnitsCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusTab(tab.id)}
                  className={`rounded-md px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                    statusTab === tab.id
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-900 text-white text-[11px] uppercase tracking-wide">
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => handleSort('unitName')}
                      className="inline-flex items-center gap-1 font-bold cursor-pointer hover:text-cyan-300"
                    >
                      Birim Adı {renderSortIcon('unitName')}
                    </button>
                  </th>
                  <th className="py-3 px-2.5 text-center">Modül</th>
                  <th className="py-3 px-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('currentCount')}
                      className="inline-flex items-center gap-1 font-bold cursor-pointer hover:text-cyan-300"
                    >
                      Mevcut {renderSortIcon('currentCount')}
                    </button>
                  </th>
                  <th className="py-3 px-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('neededCount')}
                      className="inline-flex items-center gap-1 font-bold cursor-pointer hover:text-cyan-300"
                    >
                      İhtiyaç {renderSortIcon('neededCount')}
                    </button>
                  </th>
                  <th className="py-3 px-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('deficitCount')}
                      className="inline-flex items-center gap-1 font-bold cursor-pointer hover:text-cyan-300"
                    >
                      Eksik {renderSortIcon('deficitCount')}
                    </button>
                  </th>
                  <th className="py-3 px-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('surplusCount')}
                      className="inline-flex items-center gap-1 font-bold cursor-pointer hover:text-cyan-300"
                    >
                      Fazla {renderSortIcon('surplusCount')}
                    </button>
                  </th>
                  <th className="py-3 px-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('openPositionsCount')}
                      className="inline-flex items-center gap-1 font-bold cursor-pointer hover:text-cyan-300"
                    >
                      Açık Poz. {renderSortIcon('openPositionsCount')}
                    </button>
                  </th>
                  <th className="py-3 px-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('totalRequestsCount')}
                      className="inline-flex items-center gap-1 font-bold cursor-pointer hover:text-cyan-300"
                    >
                      Top. Talep {renderSortIcon('totalRequestsCount')}
                    </button>
                  </th>
                  <th className="py-3 px-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('activeRequestsCount')}
                      className="inline-flex items-center gap-1 font-bold cursor-pointer hover:text-cyan-300"
                    >
                      Aktif {renderSortIcon('activeRequestsCount')}
                    </button>
                  </th>
                  <th className="py-3 px-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('completedRequestsCount')}
                      className="inline-flex items-center gap-1 font-bold cursor-pointer hover:text-cyan-300"
                    >
                      Tamamlanan {renderSortIcon('completedRequestsCount')}
                    </button>
                  </th>
                  <th className="py-3 px-4 text-center">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {tableUnits.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-10 text-center text-slate-500">
                      Seçili filtre veya durum sekmesi için birim kaydı bulunamadı.
                    </td>
                  </tr>
                ) : (
                  tableUnits.map((unit: UnitMetrics) => (
                    <tr
                      key={unit.unitName}
                      onClick={() => setSelectedUnitName(unit.unitName)}
                      className="hover:bg-blue-50/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{unit.unitName}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                          <span>
                            {unit.targetSource === 'custom_target'
                              ? 'Resmi norm kadro hedefi'
                              : 'Pozisyon + aktif talep hesabı'}
                          </span>
                          {unit.gapStatus === 'deficit' && (
                            <span className="text-rose-600 font-bold">· Açık</span>
                          )}
                          {unit.gapStatus === 'surplus' && (
                            <span className="text-emerald-600 font-bold">· Fazla</span>
                          )}
                          {unit.gapStatus === 'balanced' && (
                            <span className="text-slate-600 font-semibold">· Dengede</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-2.5 text-center">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border ${
                            unit.primaryModule === 'HEALTH'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : unit.primaryModule === 'PATHMATCH'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-cyan-50 text-cyan-800 border-cyan-200'
                          }`}
                        >
                          {unit.primaryModule === 'HEALTH' ? (
                            <HeartPulse className="w-3 h-3" />
                          ) : unit.primaryModule === 'PATHMATCH' ? (
                            <BriefcaseBusiness className="w-3 h-3" />
                          ) : null}
                          {unit.primaryModule === 'MIXED' ? 'KARMA' : unit.primaryModule}
                        </span>
                      </td>
                      <td className="py-3 px-2.5 text-right font-bold text-slate-900">
                        {unit.currentCount}
                      </td>
                      <td className="py-3 px-2.5 text-right font-bold text-blue-700">
                        {unit.neededCount}
                      </td>
                      <td className="py-3 px-2.5 text-right">
                        {unit.deficitCount > 0 ? (
                          <span className="font-black text-rose-700">{unit.deficitCount}</span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="py-3 px-2.5 text-right">
                        {unit.surplusCount > 0 ? (
                          <span className="font-black text-emerald-700">{unit.surplusCount}</span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="py-3 px-2.5 text-right font-semibold text-amber-700">
                        {unit.openPositionsCount}
                      </td>
                      <td className="py-3 px-2.5 text-right font-semibold text-slate-700">
                        {unit.totalRequestsCount}
                      </td>
                      <td className="py-3 px-2.5 text-right font-semibold text-amber-600">
                        {unit.activeRequestsCount}
                      </td>
                      <td className="py-3 px-2.5 text-right font-semibold text-emerald-600">
                        {unit.completedRequestsCount}
                      </td>
                      <td
                        className="py-3 px-4"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedUnitName(unit.unitName)}
                            title="Birim detayını aç"
                            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => exportSingleUnitPdf(unit)}
                            title="Birim PDF raporu indir"
                            className="p-1.5 rounded-md text-slate-500 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => exportSingleUnitExcel(unit)}
                            title="Birim Excel raporu indir"
                            className="p-1.5 rounded-md text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 transition-colors cursor-pointer"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Unit Detail Drawer */}
      <UnitDetailDrawer
        unit={selectedUnit}
        canEditTarget={filters.module === 'ALL' && filters.professionGroup === 'ALL'}
        onClose={() => setSelectedUnitName(null)}
        onSaveTarget={handleSaveTarget}
      />
    </div>
  );
};

export default function UnitComparisonModule() {
  return (
    <RequestErrorBoundary>
      <RequestAuthProvider>
        <UnitComparisonInner />
      </RequestAuthProvider>
    </RequestErrorBoundary>
  );
}
