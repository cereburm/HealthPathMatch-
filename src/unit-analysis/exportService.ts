import * as XLSX from 'xlsx';
import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';
import type { TDocumentDefinitions, Content, TableCell } from 'pdfmake/interfaces';
import { PRIORITY_META, STATUS_META, UnitRequest } from '../requests/types';
import type {
  AiUnitAnalysisResponse,
  InstitutionSummary,
  UnitAnalysisFilters,
  UnitMetrics,
} from './types';

// Register Roboto VFS fonts (full Turkish UTF-8 glyph support) safely for pdfmake 0.3.x
type PdfMakeWithVfs = typeof pdfMake & {
  addVirtualFileSystem?: (vfs: Record<string, string>) => void;
  vfs?: Record<string, string>;
};

let pdfFontsInitialized = false;
function ensurePdfFonts(): void {
  if (pdfFontsInitialized) return;
  const rawFonts = pdfFonts as unknown as {
    pdfMake?: { vfs?: Record<string, string> };
    vfs?: Record<string, string>;
    default?: Record<string, string>;
  } & Record<string, string>;

  const vfsData: Record<string, string> =
    rawFonts?.pdfMake?.vfs ??
    rawFonts?.vfs ??
    (rawFonts?.default && typeof rawFonts.default === 'object' ? rawFonts.default : rawFonts);

  const pm = pdfMake as unknown as PdfMakeWithVfs;
  if (typeof pm.addVirtualFileSystem === 'function') {
    pm.addVirtualFileSystem(vfsData);
  } else {
    pm.vfs = vfsData;
  }
  pdfFontsInitialized = true;
}

function safeFileSlug(label: string): string {
  return (label || 'rapor')
    .toLocaleLowerCase('tr-TR')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'rapor';
}

function todayStamp(): string {
  return new Date().toISOString().split('T')[0];
}

function formatNowTr(): string {
  return new Date().toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatFiltersLabel(filters: UnitAnalysisFilters): string {
  const parts: string[] = [];
  parts.push(`Modül: ${filters.module === 'ALL' ? 'Tümü (HEALTH + PATHMATCH)' : filters.module}`);
  parts.push(`Birim: ${filters.unitName === 'ALL' ? 'Tüm Birimler' : filters.unitName}`);
  parts.push(`Meslek Grubu: ${filters.professionGroup === 'ALL' ? 'Tümü' : filters.professionGroup}`);
  parts.push(
    `Talep Durumu: ${
      filters.requestStatus === 'ALL' ? 'Tümü' : STATUS_META[filters.requestStatus]?.label || filters.requestStatus
    }`
  );
  if (filters.datePreset === 'ALL') {
    parts.push('Tarih: Tüm Dönemler');
  } else if (filters.datePreset === 'CUSTOM') {
    parts.push(
      `Tarih: ${filters.customStartDate || '—'} / ${filters.customEndDate || '—'}`
    );
  } else {
    const labelMap: Record<string, string> = {
      '30D': 'Son 30 Gün',
      '90D': 'Son 90 Gün',
      '6M': 'Son 6 Ay',
    };
    parts.push(`Tarih: ${labelMap[filters.datePreset] || filters.datePreset}`);
  }
  return parts.join('  |  ');
}

function gapStatusLabel(status: UnitMetrics['gapStatus']): string {
  if (status === 'deficit') return 'Personel Açığı';
  if (status === 'surplus') return 'Fazla Personel';
  return 'Dengede / Karşılandı';
}

function targetSourceLabel(source: UnitMetrics['targetSource']): string {
  return source === 'custom_target' ? 'Resmi Norm Kadro' : 'Mevcut + Açık Poz. + Aktif Talep';
}

// =============================================================================
// EXCEL EXPORTS (multi-sheet .xlsx)
// =============================================================================

export function exportAllUnitsExcel(
  units: UnitMetrics[],
  summary: InstitutionSummary,
  filters: UnitAnalysisFilters,
  aiReport: AiUnitAnalysisResponse | null,
  requests: UnitRequest[]
): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Genel Özet
  const summaryRows: Array<[string, string | number]> = [
    ['Rapor Başlığı', 'HealthPathMatch — Genel Birim Karşılaştırması ve Personel İhtiyaç Analizi'],
    ['Oluşturulma Tarihi', formatNowTr()],
    ['Aktif Filtreler', formatFiltersLabel(filters)],
    ['', ''],
    ['Toplam Birim Sayısı', summary.totalUnits],
    ['Toplam Mevcut Personel (Tekil)', summary.totalCurrentStaff],
    ['Toplam İhtiyaç Duyulan Personel', summary.totalNeededStaff],
    ['Net Kadro Farkı (İhtiyaç - Mevcut)', summary.totalNetGap],
    ['Toplam Eksik Personel', summary.totalDeficit],
    ['Toplam Fazla Personel', summary.totalSurplus],
    ['Açık Pozisyon Sayısı', summary.totalOpenPositions],
    ['Toplam Personel Talebi', summary.totalRequests],
    ['Aktif Süreçteki Talep', summary.totalActiveRequests],
    ['1. Yeni Talep', summary.totalNewRequests],
    ['2. İnceleniyor', summary.totalInReviewRequests],
    ['3. İşleme Alındı', summary.totalInProgressRequests],
    ['4. Bilgi Bekleniyor', summary.totalAwaitingInfoRequests],
    ['5. Tamamlandı', summary.totalCompletedRequests],
    ['Arşivlenen Talep', summary.totalArchivedRequests],
    ['Açığı Olan Birim Sayısı', summary.deficitUnitsCount],
    ['Dengede / Karşılanan Birim Sayısı', summary.balancedUnitsCount],
    ['Fazla Personeli Olan Birim Sayısı', summary.surplusUnitsCount],
    ['Resmi Norm Kadro Tanımlı Birim', summary.customTargetUnitsCount],
    ['Geçmiş Dönem İç Transfer Sayısı', summary.pastMobilityTotal],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 38 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Genel Özet');

  // Sheet 2: Birim Karşılaştırması
  const unitRows = units.map((u) => ({
    'Birim Adı': u.unitName,
    Modül: u.primaryModule === 'MIXED' ? 'HEALTH + PATHMATCH' : u.primaryModule,
    'Mevcut Çalışan': u.currentCount,
    'HEALTH Mevcut': u.healthCurrentCount,
    'PATHMATCH Mevcut': u.pathmatchCurrentCount,
    'İhtiyaç Duyulan': u.neededCount,
    'Net Fark (İhtiyaç - Mevcut)': u.staffGap,
    'Eksik Personel': u.deficitCount,
    'Fazla Personel': u.surplusCount,
    'Kadro Durumu': gapStatusLabel(u.gapStatus),
    'Hesap Kaynağı': targetSourceLabel(u.targetSource),
    'Açık Pozisyon': u.openPositionsCount,
    'Toplam Talep': u.totalRequestsCount,
    'Aktif Talep': u.activeRequestsCount,
    'Yeni Talep': u.newRequestsCount,
    İnceleniyor: u.inReviewRequestsCount,
    'İşleme Alındı': u.inProgressRequestsCount,
    'Bilgi Bekleniyor': u.awaitingInfoRequestsCount,
    Tamamlandı: u.completedRequestsCount,
    Arşivlenen: u.archivedRequestsCount,
    'Geçmiş Transfer (Giriş)': u.mobilityInCount,
    'Geçmiş Transfer (Çıkış)': u.mobilityOutCount,
  }));
  const wsUnits = XLSX.utils.json_to_sheet(unitRows);
  wsUnits['!cols'] = [
    { wch: 28 },
    { wch: 18 },
    { wch: 14 },
    { wch: 13 },
    { wch: 15 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 20 },
    { wch: 28 },
    { wch: 13 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 14 },
    { wch: 15 },
    { wch: 12 },
    { wch: 12 },
    { wch: 18 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsUnits, 'Birim Karşılaştırması');

  // Sheet 3: En Yüksek 5 Açık
  const top5Rows = summary.topDeficitUnits.map((u, idx) => ({
    Sıra: idx + 1,
    'Birim Adı': u.unitName,
    'Mevcut Çalışan': u.currentCount,
    'İhtiyaç Duyulan': u.neededCount,
    'Eksik Personel': u.deficitCount,
    'Açık Pozisyon': u.openPositionsCount,
    'Aktif Talep': u.activeRequestsCount,
    'İşleme Alındı': u.inProgressRequestsCount,
    'Tamamlanan Talep': u.completedRequestsCount,
    'Hesap Kaynağı': targetSourceLabel(u.targetSource),
  }));
  const wsTop5 = XLSX.utils.json_to_sheet(
    top5Rows.length > 0
      ? top5Rows
      : [{ Bilgi: 'Mevcut filtrelerde personel açığı bulunan birim tespit edilmedi.' }]
  );
  wsTop5['!cols'] = [
    { wch: 8 },
    { wch: 28 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 13 },
    { wch: 13 },
    { wch: 14 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTop5, 'En Yüksek 5 Açık');

  // Sheet 4: Talep Kayıtları
  const reqRows = requests.map((r) => ({
    'Talep No': r.requestNumber,
    Birim: r.unitName,
    Modül: r.module,
    Kategori: r.category,
    Başlık: r.title,
    'İstenen Kaynak': r.neededResource,
    'Kişi Sayısı': r.headcount,
    Öncelik: PRIORITY_META[r.priority]?.label || r.priority,
    Durum: STATUS_META[r.status]?.label || r.status,
    'Talep Eden': r.requesterName,
    'Talep Tarihi': r.requestDate,
    'İstenen Tarih': r.desiredDate,
  }));
  const wsReqs = XLSX.utils.json_to_sheet(
    reqRows.length > 0
      ? reqRows
      : [{ Bilgi: 'Bu rapora dahil edilen kayıtlı personel talebi bulunmuyor.' }]
  );
  wsReqs['!cols'] = [
    { wch: 18 },
    { wch: 24 },
    { wch: 12 },
    { wch: 24 },
    { wch: 30 },
    { wch: 24 },
    { wch: 12 },
    { wch: 12 },
    { wch: 18 },
    { wch: 20 },
    { wch: 14 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsReqs, 'Talep Kayıtları');

  // Sheet 5: Eksik Veri ve Notlar (+ AI Özeti varsa)
  const noteRows: Array<[string, string]> = [['Tip', 'Açıklama']];
  summary.globalMissingDataNotes.forEach((n) => noteRows.push(['Eksik Veri / Bilgi', n]));
  if (aiReport) {
    noteRows.push(['AI Veri Yeterliliği', aiReport.dataSufficiency]);
    noteRows.push(['AI Yönetici Özeti', aiReport.executiveSummary]);
    noteRows.push(['AI Geçmiş Dönem Yorumu', aiReport.historicalComparison]);
    aiReport.comparativeInsights.forEach((ins) => noteRows.push(['AI Karşılaştırmalı Bulgu', ins]));
    aiReport.missingDataNotices.forEach((m) => noteRows.push(['AI Eksik Veri Bildirimi', m]));
  }
  const wsNotes = XLSX.utils.aoa_to_sheet(noteRows);
  wsNotes['!cols'] = [{ wch: 26 }, { wch: 90 }];
  XLSX.utils.book_append_sheet(wb, wsNotes, 'Eksik Veri ve Notlar');

  XLSX.writeFile(wb, `HealthPathMatch_Genel_Birim_Analizi_${todayStamp()}.xlsx`);
}

export function exportSingleUnitExcel(unit: UnitMetrics): void {
  const wb = XLSX.utils.book_new();

  const summaryRows: Array<[string, string | number]> = [
    ['Birim Raporu', unit.unitName],
    ['Oluşturulma Tarihi', formatNowTr()],
    ['Modül Kapsamı', unit.primaryModule === 'MIXED' ? 'HEALTH + PATHMATCH' : unit.primaryModule],
    ['Mevcut Çalışan Sayısı', unit.currentCount],
    ['HEALTH Çalışan Sayısı', unit.healthCurrentCount],
    ['PATHMATCH Çalışan Sayısı', unit.pathmatchCurrentCount],
    ['İhtiyaç Duyulan Personel', unit.neededCount],
    ['Hesap Kaynağı', targetSourceLabel(unit.targetSource)],
    ['Net Fark (İhtiyaç - Mevcut)', unit.staffGap],
    ['Eksik Personel', unit.deficitCount],
    ['Fazla Personel', unit.surplusCount],
    ['Durum', gapStatusLabel(unit.gapStatus)],
    ['Açık Pozisyon Sayısı', unit.openPositionsCount],
    ['Toplam Talep Sayısı', unit.totalRequestsCount],
    ['Aktif Süreçteki Talep', unit.activeRequestsCount],
    ['1. Yeni Talep', unit.newRequestsCount],
    ['2. İnceleniyor', unit.inReviewRequestsCount],
    ['3. İşleme Alındı', unit.inProgressRequestsCount],
    ['4. Bilgi Bekleniyor', unit.awaitingInfoRequestsCount],
    ['5. Tamamlandı', unit.completedRequestsCount],
    ['Arşivlenen Talep', unit.archivedRequestsCount],
    ['Geçmiş Transfer (Giriş / Çıkış)', `${unit.mobilityInCount} / ${unit.mobilityOutCount}`],
    ['', ''],
    ['Eksik Veri ve Uyarılar', unit.missingDataFlags.join(' | ') || 'Yok'],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 34 }, { wch: 56 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Birim Özeti');

  const empRows = unit.employees.map((e) => ({
    ID: e.id,
    Modül: e.module,
    'Ad Soyad': e.name,
    Unvan: e.title,
    'Meslek Grubu': e.professionGroup,
    'Deneyim (Yıl)': e.experienceYears,
    Durum: e.status,
  }));
  const wsEmp = XLSX.utils.json_to_sheet(
    empRows.length > 0 ? empRows : [{ Bilgi: 'Bu birimde kayıtlı aktif personel bulunmuyor.' }]
  );
  wsEmp['!cols'] = [
    { wch: 12 },
    { wch: 12 },
    { wch: 24 },
    { wch: 28 },
    { wch: 24 },
    { wch: 14 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsEmp, 'Mevcut Personel');

  const posRows = unit.openPositions.map((p) => ({
    ID: p.id,
    Modül: p.module,
    'Pozisyon Başlığı': p.title,
    'Meslek Grubu': p.professionGroup,
    'Açılış Tarihi': p.openDate,
    Durum: p.status,
  }));
  const wsPos = XLSX.utils.json_to_sheet(
    posRows.length > 0 ? posRows : [{ Bilgi: 'Bu birimde açık pozisyon bulunmuyor.' }]
  );
  wsPos['!cols'] = [{ wch: 12 }, { wch: 12 }, { wch: 30 }, { wch: 24 }, { wch: 14 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, wsPos, 'Açık Pozisyonlar');

  const reqRows = unit.requests.map((r) => ({
    'Talep No': r.requestNumber,
    Modül: r.module,
    Kategori: r.category,
    Başlık: r.title,
    'İstenen Kaynak': r.neededResource,
    'Kişi Sayısı': r.headcount,
    Öncelik: PRIORITY_META[r.priority]?.label || r.priority,
    Durum: STATUS_META[r.status]?.label || r.status,
    'Talep Eden': r.requesterName,
    'Talep Tarihi': r.requestDate,
    'İstenen Tarih': r.desiredDate,
  }));
  const wsReq = XLSX.utils.json_to_sheet(
    reqRows.length > 0 ? reqRows : [{ Bilgi: 'Bu birime ait kayıtlı personel talebi bulunmuyor.' }]
  );
  wsReq['!cols'] = [
    { wch: 18 },
    { wch: 12 },
    { wch: 24 },
    { wch: 28 },
    { wch: 24 },
    { wch: 12 },
    { wch: 12 },
    { wch: 18 },
    { wch: 20 },
    { wch: 14 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsReq, 'Talep Kayıtları');

  XLSX.writeFile(wb, `HealthPathMatch_Birim_${safeFileSlug(unit.unitName)}_${todayStamp()}.xlsx`);
}

// =============================================================================
// PDF EXPORTS (vector UTF-8 Turkish PDFs via pdfmake + Roboto VFS)
// =============================================================================

function kpiBox(label: string, value: string | number, color: string): TableCell {
  return {
    stack: [
      { text: label, fontSize: 7.5, color: '#64748b', bold: true },
      { text: String(value), fontSize: 15, color, bold: true, margin: [0, 3, 0, 0] },
    ],
    fillColor: '#f8fafc',
    margin: [8, 7, 8, 7],
    border: [true, true, true, true],
    borderColor: ['#e2e8f0', '#e2e8f0', '#e2e8f0', '#e2e8f0'],
  };
}

export function exportAllUnitsPdf(
  units: UnitMetrics[],
  summary: InstitutionSummary,
  filters: UnitAnalysisFilters,
  aiReport: AiUnitAnalysisResponse | null
): void {
  ensurePdfFonts();

  const unitTableBody: TableCell[][] = [
    [
      { text: 'Birim Adı', style: 'th' },
      { text: 'Modül', style: 'th', alignment: 'center' },
      { text: 'Mevcut', style: 'th', alignment: 'right' },
      { text: 'İhtiyaç', style: 'th', alignment: 'right' },
      { text: 'Eksik', style: 'th', alignment: 'right' },
      { text: 'Fazla', style: 'th', alignment: 'right' },
      { text: 'Açık Poz.', style: 'th', alignment: 'right' },
      { text: 'Talep (Top/Akt/Tam)', style: 'th', alignment: 'center' },
      { text: 'Durum', style: 'th', alignment: 'center' },
    ],
  ];

  for (const u of units) {
    const statusColor =
      u.gapStatus === 'deficit' ? '#be123c' : u.gapStatus === 'surplus' ? '#047857' : '#334155';
    unitTableBody.push([
      { text: u.unitName, fontSize: 8.2, bold: true, color: '#0f172a' },
      {
        text: u.primaryModule === 'MIXED' ? 'KARMA' : u.primaryModule,
        fontSize: 7.5,
        alignment: 'center',
        color: '#475569',
      },
      { text: String(u.currentCount), fontSize: 8.2, alignment: 'right' },
      { text: String(u.neededCount), fontSize: 8.2, alignment: 'right' },
      {
        text: String(u.deficitCount),
        fontSize: 8.2,
        alignment: 'right',
        bold: u.deficitCount > 0,
        color: u.deficitCount > 0 ? '#be123c' : '#64748b',
      },
      {
        text: String(u.surplusCount),
        fontSize: 8.2,
        alignment: 'right',
        bold: u.surplusCount > 0,
        color: u.surplusCount > 0 ? '#047857' : '#64748b',
      },
      { text: String(u.openPositionsCount), fontSize: 8.2, alignment: 'right' },
      {
        text: `${u.totalRequestsCount} / ${u.activeRequestsCount} / ${u.completedRequestsCount}`,
        fontSize: 7.8,
        alignment: 'center',
      },
      {
        text: gapStatusLabel(u.gapStatus),
        fontSize: 7.6,
        alignment: 'center',
        bold: true,
        color: statusColor,
      },
    ]);
  }

  const content: Content[] = [
    {
      columns: [
        {
          stack: [
            { text: 'HealthPathMatch', fontSize: 10, bold: true, color: '#0284c7' },
            {
              text: 'Birim Karşılaştırması ve Personel İhtiyaç Analizi',
              fontSize: 16,
              bold: true,
              color: '#0f172a',
              margin: [0, 2, 0, 2],
            },
            {
              text: 'Genel Yönetim Konsolide Raporu',
              fontSize: 9.5,
              color: '#475569',
            },
          ],
        },
        {
          stack: [
            { text: `Tarih: ${formatNowTr()}`, fontSize: 8.5, color: '#475569', alignment: 'right' },
            {
              text: `Kapsam: ${summary.totalUnits} Birim`,
              fontSize: 8.5,
              color: '#475569',
              alignment: 'right',
              margin: [0, 2, 0, 0],
            },
          ],
          width: 150,
        },
      ],
    },
    {
      text: formatFiltersLabel(filters),
      fontSize: 7.8,
      color: '#334155',
      margin: [0, 8, 0, 10],
    },
    {
      table: {
        widths: ['*', '*', '*', '*', '*', '*'],
        body: [
          [
            kpiBox('MEVCUT PERSONEL', summary.totalCurrentStaff, '#0f172a'),
            kpiBox('İHTİYAÇ DUYULAN', summary.totalNeededStaff, '#1d4ed8'),
            kpiBox('EKSİK PERSONEL', summary.totalDeficit, '#be123c'),
            kpiBox('FAZLA PERSONEL', summary.totalSurplus, '#047857'),
            kpiBox('AÇIK POZİSYON', summary.totalOpenPositions, '#b45309'),
            kpiBox('TOPLAM TALEP', summary.totalRequests, '#0369a1'),
          ],
        ],
      },
      layout: 'noBorders',
      margin: [0, 0, 0, 12],
    },
    { text: 'Birim Bazlı Karşılaştırma Tablosu', style: 'sectionTitle' },
    {
      table: {
        headerRows: 1,
        widths: ['*', 54, 40, 40, 36, 36, 44, 72, 74],
        body: unitTableBody,
      },
      layout: {
        fillColor: (rowIndex: number) => (rowIndex === 0 ? '#0f172a' : rowIndex % 2 === 0 ? '#f8fafc' : null),
        hLineColor: () => '#e2e8f0',
        vLineColor: () => '#e2e8f0',
        paddingLeft: () => 5,
        paddingRight: () => 5,
        paddingTop: () => 4,
        paddingBottom: () => 4,
      },
      margin: [0, 4, 0, 12],
    },
  ];

  if (summary.topDeficitUnits.length > 0) {
    content.push({ text: 'En Yüksek Personel Açığı Bulunan İlk 5 Birim', style: 'sectionTitle' });
    content.push({
      ul: summary.topDeficitUnits.map(
        (u) =>
          `${u.unitName}: ${u.deficitCount} eksik personel (Mevcut: ${u.currentCount}, İhtiyaç: ${u.neededCount}, Açık Pozisyon: ${u.openPositionsCount}, Aktif Talep: ${u.activeRequestsCount})`
      ),
      fontSize: 8.5,
      color: '#1e293b',
      margin: [0, 4, 0, 10],
    });
  }

  if (aiReport) {
    content.push({
      text: `Akıllı Analiz Özeti (Veri Yeterliliği: ${aiReport.dataSufficiency})`,
      style: 'sectionTitle',
    });
    content.push({
      text: aiReport.executiveSummary,
      fontSize: 8.5,
      color: '#1e293b',
      margin: [0, 3, 0, 6],
    });
    if (aiReport.priorityUnits.length > 0) {
      content.push({
        ul: aiReport.priorityUnits.map(
          (p) => `[${p.priorityLevel}] ${p.unitName}: ${p.reason} — Öneri: ${p.recommendedAction}`
        ),
        fontSize: 8.2,
        color: '#334155',
        margin: [0, 0, 0, 6],
      });
    }
    content.push({
      text: `Geçmiş Dönem Karşılaştırması: ${aiReport.historicalComparison}`,
      fontSize: 8.2,
      color: '#334155',
      italics: true,
      margin: [0, 0, 0, 10],
    });
  }

  if (summary.globalMissingDataNotes.length > 0) {
    content.push({ text: 'Veri Kapsamı ve Eksik Veri Bildirimleri', style: 'sectionTitle' });
    content.push({
      ul: summary.globalMissingDataNotes,
      fontSize: 8,
      color: '#475569',
      margin: [0, 3, 0, 4],
    });
  }

  const docDefinition: TDocumentDefinitions = {
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [28, 28, 28, 30],
    defaultStyle: { font: 'Roboto', fontSize: 9, color: '#0f172a' },
    styles: {
      sectionTitle: { fontSize: 10.5, bold: true, color: '#0f172a', margin: [0, 6, 0, 2] },
      th: { fontSize: 7.8, bold: true, color: '#ffffff' },
    },
    footer: (currentPage: number, pageCount: number) => ({
      columns: [
        {
          text: 'HealthPathMatch — Gerçek kayıtlar üzerinden otomatik oluşturulmuştur.',
          fontSize: 7,
          color: '#94a3b8',
          margin: [28, 0, 0, 0],
        },
        {
          text: `Sayfa ${currentPage} / ${pageCount}`,
          fontSize: 7,
          color: '#94a3b8',
          alignment: 'right',
          margin: [0, 0, 28, 0],
        },
      ],
    }),
    content,
  };

  pdfMake
    .createPdf(docDefinition)
    .download(`HealthPathMatch_Genel_Birim_Analizi_${todayStamp()}.pdf`);
}

export function exportSingleUnitPdf(unit: UnitMetrics): void {
  ensurePdfFonts();

  const content: Content[] = [
    {
      columns: [
        {
          stack: [
            { text: 'HealthPathMatch · Birim Bazlı Rapor', fontSize: 9.5, bold: true, color: '#0284c7' },
            { text: unit.unitName, fontSize: 18, bold: true, color: '#0f172a', margin: [0, 2, 0, 2] },
            {
              text: `Modül: ${unit.primaryModule === 'MIXED' ? 'HEALTH + PATHMATCH' : unit.primaryModule}  |  Hesap Kaynağı: ${targetSourceLabel(unit.targetSource)}`,
              fontSize: 8.5,
              color: '#475569',
            },
          ],
        },
        {
          text: `Oluşturulma:\n${formatNowTr()}`,
          fontSize: 8,
          color: '#64748b',
          alignment: 'right',
          width: 120,
        },
      ],
    },
    {
      table: {
        widths: ['*', '*', '*', '*', '*'],
        body: [
          [
            kpiBox('MEVCUT', unit.currentCount, '#0f172a'),
            kpiBox('İHTİYAÇ', unit.neededCount, '#1d4ed8'),
            kpiBox('EKSİK', unit.deficitCount, '#be123c'),
            kpiBox('FAZLA', unit.surplusCount, '#047857'),
            kpiBox('AÇIK POZ.', unit.openPositionsCount, '#b45309'),
          ],
        ],
      },
      layout: 'noBorders',
      margin: [0, 10, 0, 12],
    },
    {
      text: `Talep Özeti: Toplam ${unit.totalRequestsCount}  ·  Yeni: ${unit.newRequestsCount}  ·  İnceleniyor: ${unit.inReviewRequestsCount}  ·  İşleme Alındı: ${unit.inProgressRequestsCount}  ·  Bilgi Bekleniyor: ${unit.awaitingInfoRequestsCount}  ·  Tamamlandı: ${unit.completedRequestsCount}  ·  Arşiv: ${unit.archivedRequestsCount}`,
      fontSize: 8.5,
      color: '#334155',
      margin: [0, 0, 0, 10],
    },
    { text: `Mevcut Personel (${unit.employees.length})`, style: 'sectionTitle' },
    unit.employees.length > 0
      ? {
          table: {
            headerRows: 1,
            widths: ['*', '*', 100, 52, 48],
            body: [
              [
                { text: 'Ad Soyad', style: 'th' },
                { text: 'Unvan', style: 'th' },
                { text: 'Meslek Grubu', style: 'th' },
                { text: 'Modül', style: 'th', alignment: 'center' },
                { text: 'Deneyim', style: 'th', alignment: 'right' },
              ],
              ...unit.employees.map((e) => [
                { text: e.name, fontSize: 8, bold: true },
                { text: e.title, fontSize: 8 },
                { text: e.professionGroup, fontSize: 7.5, color: '#475569' },
                { text: e.module, fontSize: 7.5, alignment: 'center' as const },
                { text: `${e.experienceYears} yıl`, fontSize: 8, alignment: 'right' as const },
              ]),
            ],
          },
          layout: {
            fillColor: (r: number) => (r === 0 ? '#0f172a' : r % 2 === 0 ? '#f8fafc' : null),
            hLineColor: () => '#e2e8f0',
            vLineColor: () => '#e2e8f0',
            paddingLeft: () => 5,
            paddingRight: () => 5,
            paddingTop: () => 3.5,
            paddingBottom: () => 3.5,
          },
          margin: [0, 4, 0, 12],
        }
      : { text: 'Bu birimde kayıtlı aktif personel bulunmuyor.', fontSize: 8.5, color: '#64748b', margin: [0, 2, 0, 10] },

    { text: `Açık Pozisyonlar (${unit.openPositions.length})`, style: 'sectionTitle' },
    unit.openPositions.length > 0
      ? {
          ul: unit.openPositions.map(
            (p) => `[${p.module}] ${p.title} (${p.professionGroup}) — Açılış: ${p.openDate}`
          ),
          fontSize: 8.2,
          color: '#1e293b',
          margin: [0, 3, 0, 10],
        }
      : { text: 'Açık pozisyon bulunmuyor.', fontSize: 8.5, color: '#64748b', margin: [0, 2, 0, 10] },

    { text: `Personel Talepleri (${unit.requests.length})`, style: 'sectionTitle' },
    unit.requests.length > 0
      ? {
          table: {
            headerRows: 1,
            widths: [74, '*', 64, 42, 64, 52],
            body: [
              [
                { text: 'Talep No', style: 'th' },
                { text: 'Başlık / Kategori', style: 'th' },
                { text: 'Durum', style: 'th', alignment: 'center' },
                { text: 'Kişi', style: 'th', alignment: 'right' },
                { text: 'Talep Eden', style: 'th' },
                { text: 'Tarih', style: 'th', alignment: 'center' },
              ],
              ...unit.requests.map((r) => [
                { text: r.requestNumber, fontSize: 7.5, bold: true },
                { text: `${r.title}\n${r.category}`, fontSize: 7.5 },
                { text: STATUS_META[r.status]?.label || r.status, fontSize: 7.5, alignment: 'center' as const },
                { text: String(r.headcount), fontSize: 8, alignment: 'right' as const },
                { text: r.requesterName, fontSize: 7.5 },
                { text: r.requestDate, fontSize: 7.5, alignment: 'center' as const },
              ]),
            ],
          },
          layout: {
            fillColor: (r: number) => (r === 0 ? '#0f172a' : r % 2 === 0 ? '#f8fafc' : null),
            hLineColor: () => '#e2e8f0',
            vLineColor: () => '#e2e8f0',
            paddingLeft: () => 5,
            paddingRight: () => 5,
            paddingTop: () => 3.5,
            paddingBottom: () => 3.5,
          },
          margin: [0, 4, 0, 10],
        }
      : { text: 'Bu birime ait kayıtlı personel talebi bulunmuyor.', fontSize: 8.5, color: '#64748b', margin: [0, 2, 0, 10] },
  ];

  if (unit.missingDataFlags.length > 0) {
    content.push({ text: 'Eksik Veri ve Kapsam Notları', style: 'sectionTitle' });
    content.push({
      ul: unit.missingDataFlags,
      fontSize: 8,
      color: '#475569',
      margin: [0, 3, 0, 0],
    });
  }

  const docDefinition: TDocumentDefinitions = {
    pageSize: 'A4',
    pageOrientation: 'portrait',
    pageMargins: [32, 32, 32, 34],
    defaultStyle: { font: 'Roboto', fontSize: 9, color: '#0f172a' },
    styles: {
      sectionTitle: { fontSize: 10.5, bold: true, color: '#0f172a', margin: [0, 6, 0, 2] },
      th: { fontSize: 7.8, bold: true, color: '#ffffff' },
    },
    footer: (currentPage: number, pageCount: number) => ({
      columns: [
        {
          text: `HealthPathMatch — ${unit.unitName} Birim Raporu`,
          fontSize: 7,
          color: '#94a3b8',
          margin: [32, 0, 0, 0],
        },
        {
          text: `Sayfa ${currentPage} / ${pageCount}`,
          fontSize: 7,
          color: '#94a3b8',
          alignment: 'right',
          margin: [0, 0, 32, 0],
        },
      ],
    }),
    content,
  };

  pdfMake
    .createPdf(docDefinition)
    .download(`HealthPathMatch_Birim_${safeFileSlug(unit.unitName)}_${todayStamp()}.pdf`);
}
