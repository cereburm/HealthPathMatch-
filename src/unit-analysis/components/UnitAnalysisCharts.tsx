import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
  ReferenceLine,
  PieChart,
  Pie,
} from 'recharts';
import { AlertTriangle, BarChart3, CheckCircle2, ChevronRight, PieChart as PieIcon, TrendingDown } from 'lucide-react';
import type { InstitutionSummary, UnitMetrics } from '../types';

interface UnitAnalysisChartsProps {
  units: UnitMetrics[];
  summary: InstitutionSummary;
  onSelectUnit: (unit: UnitMetrics) => void;
}

function shortenUnitLabel(name: string): string {
  if (name.length <= 16) return name;
  return `${name.slice(0, 14)}…`;
}

const DISTRIBUTION_COLORS = [
  '#2563eb',
  '#059669',
  '#0891b2',
  '#6366f1',
  '#0ea5e9',
  '#14b8a6',
  '#475569',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
];

export const UnitAnalysisCharts: React.FC<UnitAnalysisChartsProps> = ({
  units,
  summary,
  onSelectUnit,
}) => {
  const compareChartData = units.slice(0, 12).map((u) => ({
    unitName: u.unitName,
    shortName: shortenUnitLabel(u.unitName),
    Mevcut: u.currentCount,
    İhtiyaç: u.neededCount,
    Eksik: u.deficitCount,
    Fazla: u.surplusCount,
    NetFark: u.staffGap,
    HEALTH: u.healthCurrentCount,
    PATHMATCH: u.pathmatchCurrentCount,
  }));

  const distributionData = units
    .filter((u) => u.currentCount > 0)
    .sort((a, b) => b.currentCount - a.currentCount)
    .slice(0, 10)
    .map((u) => ({
      name: u.unitName,
      shortName: shortenUnitLabel(u.unitName),
      value: u.currentCount,
    }));

  if (units.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
        <BarChart3 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
        <p className="text-sm font-semibold text-slate-700">
          Seçili filtreler için görüntülenecek birim verisi bulunmuyor.
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Tarih aralığını, modül veya meslek grubu filtresini genişleterek tekrar deneyin.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* 1. Mevcut vs. İhtiyaç Duyulan Karşılaştırmalı Sütun Grafiği */}
      <div className="xl:col-span-8 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              Mevcut Personel ve İhtiyaç Duyulan Personel Karşılaştırması
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Birim bazlı aktif kadro ve hesaplanan/hedeflenen toplam ihtiyaç
            </p>
          </div>
          {units.length > 12 && (
            <span className="text-[11px] font-medium text-slate-500">İlk 12 birim</span>
          )}
        </div>
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={compareChartData}
              margin={{ top: 8, right: 12, left: -12, bottom: 48 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="shortName"
                tick={{ fontSize: 10, fill: '#475569' }}
                angle={-28}
                textAnchor="end"
                interval={0}
                height={56}
              />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip
                cursor={{ fill: '#f1f5f9' }}
                contentStyle={{
                  borderRadius: '10px',
                  borderColor: '#cbd5e1',
                  fontSize: '12px',
                  boxShadow: '0 8px 20px rgba(15, 23, 42, 0.08)',
                }}
                labelFormatter={(_label, payload) => {
                  const first = payload?.[0]?.payload as { unitName?: string } | undefined;
                  return first?.unitName || '';
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '4px' }} />
              <Bar dataKey="Mevcut" fill="#0f172a" radius={[5, 5, 0, 0]} maxBarSize={26} />
              <Bar dataKey="İhtiyaç" fill="#2563eb" radius={[5, 5, 0, 0]} maxBarSize={26} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2. En Yüksek Personel Açığı Bulunan İlk 5 Birim */}
      <div className="xl:col-span-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600" />
            En Yüksek Açığı Olan İlk 5 Birim
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Öncelikli değerlendirme gerektiren kadro açıkları
          </p>
        </div>

        {summary.topDeficitUnits.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center rounded-lg bg-emerald-50/70 border border-emerald-200/70 p-6 text-center">
            <CheckCircle2 className="w-7 h-7 text-emerald-600 mb-2" />
            <p className="text-xs font-bold text-emerald-900">
              Personel açığı bulunan birim yok
            </p>
            <p className="text-[11px] text-emerald-700 mt-1">
              Mevcut filtrelerde tüm birimlerin kayıtlı ihtiyacı karşılanmış görünüyor.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5 flex-1">
            {summary.topDeficitUnits.map((unit, idx) => {
              const maxDef = summary.topDeficitUnits[0].deficitCount || 1;
              const widthPct = Math.max(12, Math.round((unit.deficitCount / maxDef) * 100));
              return (
                <button
                  key={unit.unitName}
                  type="button"
                  onClick={() => onSelectUnit(unit)}
                  className="w-full text-left rounded-lg border border-slate-200 hover:border-rose-300 hover:bg-rose-50/30 p-2.5 transition-all group cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-md bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {unit.unitName}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-xs font-black text-rose-700">
                        -{unit.deficitCount}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-rose-600 transition-colors" />
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-rose-500 to-rose-600"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500">
                    <span>
                      Mevcut: <strong className="text-slate-700">{unit.currentCount}</strong> · İhtiyaç:{' '}
                      <strong className="text-slate-700">{unit.neededCount}</strong>
                    </span>
                    <span>
                      {unit.openPositionsCount} poz. · {unit.activeRequestsCount} aktif talep
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Birimlerin Personel Açığı / Fazlası Grafiği */}
      <div className="xl:col-span-7 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <TrendingDown className="w-4 h-4 text-rose-600" />
            Birim Bazlı Personel Açığı / Fazlası (İhtiyaç − Mevcut)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Pozitif değerler eksik personeli (kırmızı), negatif değerler fazla personeli (yeşil) gösterir
          </p>
        </div>
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={compareChartData}
              margin={{ top: 8, right: 12, left: -12, bottom: 48 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="shortName"
                tick={{ fontSize: 10, fill: '#475569' }}
                angle={-28}
                textAnchor="end"
                interval={0}
                height={56}
              />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
              <ReferenceLine y={0} stroke="#475569" strokeWidth={1.2} />
              <Tooltip
                cursor={{ fill: '#f1f5f9' }}
                contentStyle={{
                  borderRadius: '10px',
                  borderColor: '#cbd5e1',
                  fontSize: '12px',
                }}
                labelFormatter={(_label, payload) => {
                  const first = payload?.[0]?.payload as { unitName?: string } | undefined;
                  return first?.unitName || '';
                }}
                formatter={(value) => {
                  const num = Number(value);
                  if (num > 0) return [`${num} eksik personel`, 'Kadro Farkı'];
                  if (num < 0) return [`${Math.abs(num)} fazla personel`, 'Kadro Farkı'];
                  return ['Dengede (0)', 'Kadro Farkı'];
                }}
              />
              <Bar dataKey="NetFark" radius={[4, 4, 0, 0]} maxBarSize={28}>
                {compareChartData.map((entry, idx) => (
                  <Cell
                    key={`gap-${entry.unitName}-${idx}`}
                    fill={
                      entry.NetFark > 0
                        ? '#e11d48'
                        : entry.NetFark < 0
                        ? '#059669'
                        : '#94a3b8'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 4. Birim Bazında Personel Dağılımı */}
      <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <PieIcon className="w-4 h-4 text-cyan-600" />
            Birim Bazında Personel Dağılımı
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Toplam {summary.totalCurrentStaff} tekil aktif çalışanın birimlere göre payı
          </p>
        </div>
        {distributionData.length === 0 ? (
          <div className="h-[260px] flex items-center justify-center text-xs text-slate-500">
            Seçili filtrelerde aktif personel kaydı bulunmuyor.
          </div>
        ) : (
          <div className="h-[260px] w-full flex flex-col sm:flex-row items-center gap-2">
            <div className="w-full sm:w-[54%] h-[200px] sm:h-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={distributionData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {distributionData.map((entry, idx) => (
                      <Cell
                        key={`dist-${entry.name}`}
                        fill={DISTRIBUTION_COLORS[idx % DISTRIBUTION_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val, name) => {
                      const num = Number(val);
                      const pct =
                        summary.totalCurrentStaff > 0
                          ? Math.round((num / summary.totalCurrentStaff) * 100)
                          : 0;
                      return [`${num} kişi (%${pct})`, String(name)];
                    }}
                    contentStyle={{
                      borderRadius: '10px',
                      borderColor: '#cbd5e1',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="w-full sm:w-[46%] max-h-[240px] overflow-y-auto space-y-1.5 pr-1">
              {distributionData.map((item, idx) => {
                const pct =
                  summary.totalCurrentStaff > 0
                    ? Math.round((item.value / summary.totalCurrentStaff) * 100)
                    : 0;
                return (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{
                          backgroundColor:
                            DISTRIBUTION_COLORS[idx % DISTRIBUTION_COLORS.length],
                        }}
                      />
                      <span className="truncate text-slate-700" title={item.name}>
                        {item.name}
                      </span>
                    </div>
                    <span className="font-bold text-slate-900 shrink-0">
                      {item.value} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 5. Talep Süreç Aşama Dağılımı (5 Aşamalı Takip) */}
      <div className="xl:col-span-12 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-600" />
              Talep Süreç Aşama Dağılımı (5 Aşamalı Merkezi Takip)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Yeni Talep, İnceleniyor, İşleme Alındı, Bilgi Bekleniyor ve Tamamlandı aşamalarındaki güncel talep sayıları
            </p>
          </div>
          <div className="text-[11px] text-slate-600 font-semibold">
            Toplam: <strong className="text-slate-900">{summary.totalRequests}</strong> · Aktif:{' '}
            <strong className="text-amber-700">{summary.totalActiveRequests}</strong> · Arşivlenen:{' '}
            <strong className="text-slate-700">{summary.totalArchivedRequests}</strong>
          </div>
        </div>
        <div className="h-[210px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={[
                { name: '1. Yeni Talep', count: summary.totalNewRequests, color: '#0284c7' },
                { name: '2. İnceleniyor', count: summary.totalInReviewRequests, color: '#4f46e5' },
                { name: '3. İşleme Alındı', count: summary.totalInProgressRequests, color: '#d97706' },
                { name: '4. Bilgi Bekleniyor', count: summary.totalAwaitingInfoRequests, color: '#7c3aed' },
                { name: '5. Tamamlandı', count: summary.totalCompletedRequests, color: '#059669' },
              ]}
              margin={{ top: 8, right: 16, left: -12, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} interval={0} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip
                cursor={{ fill: '#f1f5f9' }}
                contentStyle={{
                  borderRadius: '10px',
                  borderColor: '#cbd5e1',
                  fontSize: '12px',
                }}
                formatter={(value) => [`${value} talep`, 'Kayıt Sayısı']}
              />
              <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={56}>
                <Cell fill="#0284c7" />
                <Cell fill="#4f46e5" />
                <Cell fill="#d97706" />
                <Cell fill="#7c3aed" />
                <Cell fill="#059669" />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
