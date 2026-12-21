import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  BriefcaseBusiness,
  ClipboardList,
  Download,
  FileSpreadsheet,
  HeartPulse,
  RotateCcw,
  Save,
  Target,
  Users,
  X,
} from 'lucide-react';
import { ProfileAvatar } from '../../components/common/ProfileAvatar';
import { PRIORITY_META, STATUS_META } from '../../requests/types';
import { exportSingleUnitExcel, exportSingleUnitPdf } from '../exportService';
import type { UnitMetrics } from '../types';

interface UnitDetailDrawerProps {
  unit: UnitMetrics | null;
  canEditTarget: boolean;
  onClose: () => void;
  onSaveTarget: (unitName: string, target: number | null) => void;
}

export const UnitDetailDrawer: React.FC<UnitDetailDrawerProps> = ({
  unit,
  canEditTarget,
  onClose,
  onSaveTarget,
}) => {
  const [targetInput, setTargetInput] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (unit) {
      setTargetInput(unit.customTarget !== null ? String(unit.customTarget) : '');
      setSavedNotice(null);
    }
  }, [unit]);

  if (!unit) return null;

  const handleSaveTarget = () => {
    const trimmed = targetInput.trim();
    if (!trimmed) {
      onSaveTarget(unit.unitName, null);
      setSavedNotice('Resmi kadro hedefi kaldırıldı; otomatik talep+pozisyon hesabına dönüldü.');
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0 || !Number.isInteger(parsed)) {
      setSavedNotice('Lütfen 0 veya pozitif bir tam sayı girin.');
      return;
    }
    onSaveTarget(unit.unitName, parsed);
    setSavedNotice(`Resmi norm kadro hedefi ${parsed} olarak kaydedildi.`);
  };

  const handleResetTarget = () => {
    setTargetInput('');
    onSaveTarget(unit.unitName, null);
    setSavedNotice('Resmi kadro hedefi temizlendi.');
  };

  return (
    <div className="fixed inset-0 z-[120] flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <aside className="relative z-10 w-full max-w-2xl bg-white shadow-2xl h-full flex flex-col border-l border-slate-200">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-950 text-white flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-cyan-300">
              <span>Birim Detay Raporu</span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-300">
                {unit.primaryModule === 'MIXED' ? 'HEALTH + PATHMATCH' : unit.primaryModule}
              </span>
            </div>
            <h2 className="text-lg font-black tracking-tight mt-0.5 truncate">
              {unit.unitName}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => exportSingleUnitPdf(unit)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white px-2.5 py-1.5 text-[11px] font-bold border border-slate-700 transition-colors cursor-pointer"
              title="Bu birim için PDF rapor indir"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={() => exportSingleUnitExcel(unit)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer"
              title="Bu birim için Excel rapor indir"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Kapat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-slate-50">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="rounded-lg bg-white border border-slate-200 p-3">
              <div className="text-[10px] font-bold uppercase text-slate-500">Mevcut</div>
              <div className="text-xl font-black text-slate-900 mt-0.5">{unit.currentCount}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                H:{unit.healthCurrentCount} · P:{unit.pathmatchCurrentCount}
              </div>
            </div>
            <div className="rounded-lg bg-white border border-slate-200 p-3">
              <div className="text-[10px] font-bold uppercase text-slate-500">İhtiyaç</div>
              <div className="text-xl font-black text-blue-700 mt-0.5">{unit.neededCount}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {unit.targetSource === 'custom_target' ? 'Resmi hedef' : 'Poz.+Talep'}
              </div>
            </div>
            <div className="rounded-lg bg-white border border-rose-200 p-3">
              <div className="text-[10px] font-bold uppercase text-rose-600">Eksik</div>
              <div className="text-xl font-black text-rose-700 mt-0.5">{unit.deficitCount}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">Açık kadro</div>
            </div>
            <div className="rounded-lg bg-white border border-emerald-200 p-3">
              <div className="text-[10px] font-bold uppercase text-emerald-600">Fazla</div>
              <div className="text-xl font-black text-emerald-700 mt-0.5">{unit.surplusCount}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">Kadro fazlası</div>
            </div>
            <div className="rounded-lg bg-white border border-amber-200 p-3 col-span-2 sm:col-span-1">
              <div className="text-[10px] font-bold uppercase text-amber-600">Açık Poz.</div>
              <div className="text-xl font-black text-amber-700 mt-0.5">
                {unit.openPositionsCount}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {unit.totalRequestsCount} talep
              </div>
            </div>
          </div>

          {/* Official Norm Kadro Target Editor */}
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-blue-600" />
                  Resmi Norm Kadro Hedefi (İsteğe Bağlı)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Boş bırakıldığında ihtiyaç, gerçek kayıtlardan (Mevcut + Açık Pozisyon + Aktif Talep) hesaplanır.
                  Mevcut çalışanın altında bir resmi hedef girildiğinde fazla personel otomatik ayrı gösterilir.
                </p>
              </div>
            </div>
            {canEditTarget ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  placeholder="Örn: 5"
                  className="w-32 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                <button
                  type="button"
                  onClick={handleSaveTarget}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Kaydet
                </button>
                {unit.customTarget !== null && (
                  <button
                    type="button"
                    onClick={handleResetTarget}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Hedefi Kaldır
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-2 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Resmi norm kadro hedefi yalnızca <strong>Modül: Tümü</strong> ve{' '}
                <strong>Meslek Grubu: Tümü</strong> seçiliyken düzenlenebilir.
              </p>
            )}
            {savedNotice && (
              <p className="mt-2 text-[11px] font-medium text-blue-700">{savedNotice}</p>
            )}
          </div>

          {/* Past Mobility Quick Summary */}
          <div className="rounded-xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-cyan-50 text-cyan-700 flex items-center justify-center">
                <ArrowLeftRight className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">Geçmiş Dönem İç Transferler</div>
                <div className="text-[11px] text-slate-500">
                  Seçili tarih aralığında birime giriş ve çıkış hareketleri
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs font-bold shrink-0">
              <span className="text-emerald-700">Giriş: {unit.mobilityInCount}</span>
              <span className="text-slate-300">|</span>
              <span className="text-amber-700">Çıkış: {unit.mobilityOutCount}</span>
            </div>
          </div>

          {/* Missing data warnings */}
          {unit.missingDataFlags.length > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4">
              <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5 mb-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                Eksik Veri ve Kapsam Notları
              </div>
              <ul className="space-y-1 text-[11px] text-amber-800 list-disc pl-4">
                {unit.missingDataFlags.map((flag, i) => (
                  <li key={i}>{flag}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Active Employees List with real AI portraits */}
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mb-3">
              <Users className="w-4 h-4 text-slate-600" />
              Mevcut Personel ({unit.employees.length})
            </h3>
            {unit.employees.length === 0 ? (
              <p className="text-xs text-slate-500">
                Bu birimde aktif personel kaydı bulunmuyor.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {unit.employees.map((emp) => (
                  <div
                    key={emp.uniqueKey}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ProfileAvatar personId={emp.id} name={emp.name} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {emp.name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {emp.title} · {emp.professionGroup}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-[10px]">
                      <span
                        className={`inline-flex items-center gap-1 font-bold px-2 py-0.5 rounded border ${
                          emp.module === 'HEALTH'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {emp.module === 'HEALTH' ? (
                          <HeartPulse className="w-3 h-3" />
                        ) : (
                          <BriefcaseBusiness className="w-3 h-3" />
                        )}
                        {emp.module}
                      </span>
                      <span className="text-slate-500 font-semibold">{emp.experienceYears} yıl</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Open Positions */}
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <h3 className="text-xs font-bold text-slate-900 mb-3">
              Açık Pozisyonlar ({unit.openPositions.length})
            </h3>
            {unit.openPositions.length === 0 ? (
              <p className="text-xs text-slate-500">Bu birimde açık pozisyon bulunmuyor.</p>
            ) : (
              <div className="space-y-2">
                {unit.openPositions.map((pos) => (
                  <div
                    key={pos.uniqueKey}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{pos.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {pos.professionGroup} · Açılış: {pos.openDate}
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-slate-700 shrink-0">
                      {pos.module}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Unit Requests */}
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mb-3">
              <ClipboardList className="w-4 h-4 text-cyan-600" />
              Birimden Gelen Personel Talepleri ({unit.requests.length})
            </h3>
            {unit.requests.length === 0 ? (
              <p className="text-xs text-slate-500">
                Bu birime ait kayıtlı personel talebi bulunmuyor.
              </p>
            ) : (
              <div className="space-y-2">
                {unit.requests.map((req) => {
                  const sMeta = STATUS_META[req.status];
                  const pMeta = PRIORITY_META[req.priority];
                  return (
                    <div
                      key={req.id}
                      className="rounded-lg border border-slate-200 p-3 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono text-slate-500">
                            {req.requestNumber} · {req.module} · {req.requestDate}
                          </div>
                          <div className="text-xs font-bold text-slate-900">{req.title}</div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded border ${sMeta.bg} ${sMeta.text} ${sMeta.border}`}
                          >
                            {sMeta.label}
                          </span>
                          {req.archived && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                              Arşiv
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                        <span>{req.category}</span>
                        <span>·</span>
                        <span>
                          <strong>{req.headcount}</strong> kişi
                        </span>
                        <span>·</span>
                        <span className={pMeta.text}>Öncelik: {pMeta.label}</span>
                        <span>·</span>
                        <span>{req.requesterName}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
