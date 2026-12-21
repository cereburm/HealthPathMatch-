import { MOCK_EMPLOYEES } from '../data/mockEmployees';
import { MOCK_POSITIONS } from '../data/mockPositions';
import {
  INITIAL_EMPLOYEES,
  INITIAL_MOBILITY_RECORDS,
  INITIAL_POSITIONS,
} from '../pathmatch/data/seedData';
import type { Employee as HealthEmployee, Position as HealthPosition } from '../types';
import type {
  Employee as PmEmployee,
  Position as PmPosition,
  MobilityRecord as PmMobility,
} from '../pathmatch/types';
import { normalizeRequestStatus, RequestModule, UnitRequest } from '../requests/types';
import type {
  DatePreset,
  HistoricalMobilityItem,
  InstitutionSummary,
  ProfessionGroup,
  RequestsCoverageStatus,
  UnifiedEmployeeRecord,
  UnifiedPositionRecord,
  UnitAnalysisFilters,
  UnitMetrics,
  UnitTargetMap,
} from './types';

export const UNIT_TARGETS_STORAGE_KEY = 'healthpathmatch_unit_targets_v1';

// Deterministic canonical mapping aligning HEALTH, PATHMATCH, and Requests unit spellings
// without losing or double-counting any record.
export function canonicalUnitName(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'Belirtilmemiş Birim';
  const low = trimmed.toLocaleLowerCase('tr-TR');

  if (low === 'genel yoğun bakım ünitesi' || low === 'genel yoğun bakım') {
    return 'Genel Yoğun Bakım';
  }
  if (low === 'cerrahi yoğun bakım') {
    return 'Cerrahi Yoğun Bakım';
  }
  if (low === 'kalp ve damar cerrahisi yoğun bakım' || low === 'kalp ve damar cerrahisi') {
    return 'Kalp ve Damar Cerrahisi';
  }
  if (low === 'koroner yoğun bakım') {
    return 'Koroner Yoğun Bakım';
  }
  if (low === 'acil tıp kliniği' || low === 'acil servis' || low === 'acil tıp') {
    return 'Acil Tıp Kliniği';
  }
  if (
    low === 'biyomedikal ve klinik mühendislik' ||
    low === 'klinik mühendislik' ||
    low === 'teknik servis' ||
    low === 'biyomedikal & mühendislik'
  ) {
    return 'Biyomedikal & Mühendislik';
  }
  if (low === 'hasta hizmetleri ve misafir deneyimi' || low === 'hasta hizmetleri') {
    return 'Hasta Hizmetleri';
  }
  if (low === 'hemşirelik hizmetleri direktörlüğü' || low === 'hemşirelik hizmetleri') {
    return 'Hemşirelik Hizmetleri';
  }
  if (low === 'insan kaynakları' || low === 'insan kaynakları & eğitim') {
    return 'İnsan Kaynakları & Eğitim';
  }

  return trimmed;
}

export function classifyProfession(title: string, category?: string): Exclude<ProfessionGroup, 'ALL'> {
  const text = `${title || ''} ${category || ''}`.toLocaleLowerCase('tr-TR');

  if (text.includes('doktor') || text.includes('hekim') || text.includes('tabip')) {
    return 'Doktor';
  }
  if (text.includes('paramedik') || text.includes('acil tıp tekniker')) {
    return 'Paramedik / Acil Sağlık';
  }
  if (text.includes('biyomedikal') || text.includes('teknik') || text.includes('mühendisliği')) {
    if (text.includes('veri') || text.includes('yazılım') || text.includes('frontend') || text.includes('devops')) {
      return 'Veri & Teknoloji';
    }
    return 'Biyomedikal & Teknik';
  }
  if (text.includes('hemşire') || text.includes('kvc') || text.includes('süpervizör') || text.includes('klinik koordinatör')) {
    return 'Hemşire';
  }
  if (
    text.includes('hasta danışman') ||
    text.includes('hasta kayıt') ||
    text.includes('hasta kabul') ||
    text.includes('hasta hizmet')
  ) {
    return 'Hasta Hizmetleri & Destek';
  }
  if (
    text.includes('data') ||
    text.includes('veri') ||
    text.includes('frontend') ||
    text.includes('devops') ||
    text.includes('scrum') ||
    text.includes('yazılım') ||
    text.includes('analist')
  ) {
    return 'Veri & Teknoloji';
  }

  return 'İK, Finans & Operasyon';
}

export function readSavedUnitTargets(): UnitTargetMap {
  try {
    const raw = localStorage.getItem(UNIT_TARGETS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: UnitTargetMap = {};
    Object.entries(parsed).forEach(([k, v]) => {
      const n = Number(v);
      if (typeof k === 'string' && k.trim() && Number.isFinite(n) && n >= 0) {
        clean[k.trim()] = Math.round(n);
      }
    });
    return clean;
  } catch {
    return {};
  }
}

export function saveUnitTarget(unitName: string, target: number | null): UnitTargetMap {
  const current = readSavedUnitTargets();
  if (target === null || !Number.isFinite(target) || target < 0) {
    delete current[unitName];
  } else {
    current[unitName] = Math.round(target);
  }
  localStorage.setItem(UNIT_TARGETS_STORAGE_KEY, JSON.stringify(current));
  return current;
}

export interface LoadedRawDatasets {
  employees: UnifiedEmployeeRecord[];
  positions: UnifiedPositionRecord[];
  mobility: HistoricalMobilityItem[];
  healthSource: 'api' | 'local_fallback';
  pathmatchSource: 'local_storage' | 'seed';
}

export async function loadUnifiedWorkforceData(): Promise<LoadedRawDatasets> {
  // 1. Live HEALTH records from Express API
  let healthEmployees: HealthEmployee[] = MOCK_EMPLOYEES;
  let healthPositions: HealthPosition[] = MOCK_POSITIONS;
  let healthSource: 'api' | 'local_fallback' = 'api';

  try {
    const [empRes, posRes] = await Promise.all([
      fetch('/api/employees'),
      fetch('/api/positions'),
    ]);
    if (empRes.ok && posRes.ok) {
      const empJson = await empRes.json();
      const posJson = await posRes.json();
      if (Array.isArray(empJson?.data)) healthEmployees = empJson.data;
      if (Array.isArray(posJson?.data)) healthPositions = posJson.data;
    } else {
      healthSource = 'local_fallback';
    }
  } catch {
    healthSource = 'local_fallback';
  }

  // 2. Live PATHMATCH records from the shared localStorage keys managed by PathMatchApp
  let pmEmployees: PmEmployee[] = INITIAL_EMPLOYEES;
  let pmPositions: PmPosition[] = INITIAL_POSITIONS;
  let pathmatchSource: 'local_storage' | 'seed' = 'seed';

  try {
    const savedEmp = localStorage.getItem('pathmatch_employees');
    const savedPos = localStorage.getItem('pathmatch_positions');
    if (savedEmp) {
      const parsed = JSON.parse(savedEmp);
      if (Array.isArray(parsed)) {
        pmEmployees = parsed;
        pathmatchSource = 'local_storage';
      }
    }
    if (savedPos) {
      const parsed = JSON.parse(savedPos);
      if (Array.isArray(parsed)) {
        pmPositions = parsed;
        pathmatchSource = 'local_storage';
      }
    }
  } catch {
    pathmatchSource = 'seed';
  }

  // 3. Deduplicate employees strictly by `${module}:${id}`
  const seenEmployeeKeys = new Set<string>();
  const unifiedEmployees: UnifiedEmployeeRecord[] = [];

  for (const e of healthEmployees) {
    const uniqueKey = `HEALTH:${e.id}`;
    if (seenEmployeeKeys.has(uniqueKey)) continue;
    seenEmployeeKeys.add(uniqueKey);
    unifiedEmployees.push({
      uniqueKey,
      id: e.id,
      module: 'HEALTH',
      name: e.name,
      title: e.title,
      rawDepartment: e.department,
      unitName: canonicalUnitName(e.department),
      professionGroup: classifyProfession(e.title),
      experienceYears: e.experienceYears,
      status: e.status,
    });
  }

  for (const e of pmEmployees) {
    const uniqueKey = `PATHMATCH:${e.id}`;
    if (seenEmployeeKeys.has(uniqueKey)) continue;
    seenEmployeeKeys.add(uniqueKey);
    unifiedEmployees.push({
      uniqueKey,
      id: e.id,
      module: 'PATHMATCH',
      name: e.name,
      title: e.title,
      rawDepartment: e.department,
      unitName: canonicalUnitName(e.department),
      professionGroup: classifyProfession(e.title),
      experienceYears: e.experienceYears,
      status: e.currentStatus,
    });
  }

  // 4. Deduplicate positions strictly by `${module}:${id}`
  const seenPosKeys = new Set<string>();
  const unifiedPositions: UnifiedPositionRecord[] = [];

  for (const p of healthPositions) {
    const uniqueKey = `HEALTH:${p.id}`;
    if (seenPosKeys.has(uniqueKey)) continue;
    seenPosKeys.add(uniqueKey);
    unifiedPositions.push({
      uniqueKey,
      id: p.id,
      module: 'HEALTH',
      title: p.title,
      rawDepartment: p.department,
      unitName: canonicalUnitName(p.department),
      professionGroup: classifyProfession(p.title),
      openDate: p.openDate,
      status: p.status,
      isOpen: p.status !== 'closed',
    });
  }

  for (const p of pmPositions) {
    const uniqueKey = `PATHMATCH:${p.id}`;
    if (seenPosKeys.has(uniqueKey)) continue;
    seenPosKeys.add(uniqueKey);
    unifiedPositions.push({
      uniqueKey,
      id: p.id,
      module: 'PATHMATCH',
      title: p.title,
      rawDepartment: p.department,
      unitName: canonicalUnitName(p.department),
      professionGroup: classifyProfession(p.title),
      openDate: p.openSince,
      status: p.status,
      isOpen: p.status !== 'Kapatıldı',
    });
  }

  // 5. Real historical internal mobility records from PATHMATCH
  const mobility: HistoricalMobilityItem[] = (INITIAL_MOBILITY_RECORDS as PmMobility[]).map((m) => ({
    id: m.id,
    employeeName: m.employeeName,
    fromUnit: canonicalUnitName(m.fromDepartment),
    toUnit: canonicalUnitName(m.toDepartment),
    fromRole: m.fromRole,
    toRole: m.toRole,
    date: m.date,
    matchScore: m.matchScore,
  }));

  return {
    employees: unifiedEmployees,
    positions: unifiedPositions,
    mobility,
    healthSource,
    pathmatchSource,
  };
}

function getDateBounds(
  preset: DatePreset,
  customStart: string,
  customEnd: string
): { start: string | null; end: string | null } {
  if (preset === 'ALL') return { start: null, end: null };
  if (preset === 'CUSTOM') {
    return {
      start: customStart || null,
      end: customEnd || null,
    };
  }
  const now = new Date();
  const days = preset === '30D' ? 30 : preset === '90D' ? 90 : 183;
  const startDate = new Date(now.getTime() - days * 86400000);
  return {
    start: startDate.toISOString().split('T')[0],
    end: now.toISOString().split('T')[0],
  };
}

function isDateInRange(
  dateStr: string | undefined,
  bounds: { start: string | null; end: string | null }
): boolean {
  if (!bounds.start && !bounds.end) return true;
  if (!dateStr) return false;
  if (bounds.start && dateStr < bounds.start) return false;
  if (bounds.end && dateStr > bounds.end) return false;
  return true;
}

export function computeUnitAnalysis(params: {
  employees: UnifiedEmployeeRecord[];
  positions: UnifiedPositionRecord[];
  requests: UnitRequest[];
  mobility: HistoricalMobilityItem[];
  unitTargets: UnitTargetMap;
  filters: UnitAnalysisFilters;
  requestsCoverage: RequestsCoverageStatus;
}): { units: UnitMetrics[]; summary: InstitutionSummary; allUnitNames: string[] } {
  const {
    employees,
    positions,
    requests,
    mobility,
    unitTargets,
    filters,
    requestsCoverage,
  } = params;

  const bounds = getDateBounds(
    filters.datePreset,
    filters.customStartDate,
    filters.customEndDate
  );

  // Full list of canonical unit names for filter dropdown
  const allUnitSet = new Set<string>();
  employees.forEach((e) => allUnitSet.add(e.unitName));
  positions.forEach((p) => allUnitSet.add(p.unitName));
  requests.forEach((r) => allUnitSet.add(canonicalUnitName(r.unitName)));
  const allUnitNames = Array.from(allUnitSet).sort((a, b) => a.localeCompare(b, 'tr'));

  // Filter raw datasets strictly according to active filters
  const filteredEmployees = employees.filter((e) => {
    if (filters.module !== 'ALL' && e.module !== filters.module) return false;
    if (filters.professionGroup !== 'ALL' && e.professionGroup !== filters.professionGroup) return false;
    if (filters.unitName !== 'ALL' && e.unitName !== filters.unitName) return false;
    return true;
  });

  const filteredPositions = positions.filter((p) => {
    if (!p.isOpen) return false;
    if (filters.module !== 'ALL' && p.module !== filters.module) return false;
    if (filters.professionGroup !== 'ALL' && p.professionGroup !== filters.professionGroup) return false;
    if (filters.unitName !== 'ALL' && p.unitName !== filters.unitName) return false;
    if (!isDateInRange(p.openDate, bounds)) return false;
    return true;
  });

  const filteredRequests = requests.filter((r) => {
    const unit = canonicalUnitName(r.unitName);
    if (filters.module !== 'ALL' && r.module !== filters.module) return false;
    if (filters.unitName !== 'ALL' && unit !== filters.unitName) return false;
    if (filters.requestStatus !== 'ALL' && normalizeRequestStatus(r.status) !== filters.requestStatus) return false;
    if (
      filters.professionGroup !== 'ALL' &&
      classifyProfession(r.neededResource, r.category) !== filters.professionGroup
    ) {
      return false;
    }
    if (!isDateInRange(r.requestDate, bounds)) return false;
    return true;
  });

  // Collect units present after filtering (keep selected unit if explicitly chosen)
  const unitSet = new Set<string>();
  filteredEmployees.forEach((e) => unitSet.add(e.unitName));
  filteredPositions.forEach((p) => unitSet.add(p.unitName));
  filteredRequests.forEach((r) => unitSet.add(canonicalUnitName(r.unitName)));
  if (filters.unitName !== 'ALL') unitSet.add(filters.unitName);

  const unitList = Array.from(unitSet).sort((a, b) => a.localeCompare(b, 'tr'));

  const units: UnitMetrics[] = unitList.map((unitName) => {
    const uEmps = filteredEmployees.filter((e) => e.unitName === unitName);
    const uPos = filteredPositions.filter((p) => p.unitName === unitName);
    const uReqs = filteredRequests.filter((r) => canonicalUnitName(r.unitName) === unitName);

    // Extra deduplication safeguard
    const uniqueEmpMap = new Map<string, UnifiedEmployeeRecord>();
    uEmps.forEach((e) => uniqueEmpMap.set(e.uniqueKey, e));
    const dedupedEmps = Array.from(uniqueEmpMap.values());

    const healthCurrentCount = dedupedEmps.filter((e) => e.module === 'HEALTH').length;
    const pathmatchCurrentCount = dedupedEmps.filter((e) => e.module === 'PATHMATCH').length;
    const currentCount = dedupedEmps.length;

    const moduleSet = new Set<RequestModule>();
    dedupedEmps.forEach((e) => moduleSet.add(e.module));
    uPos.forEach((p) => moduleSet.add(p.module));
    uReqs.forEach((r) => moduleSet.add(r.module));
    const modulesPresent = Array.from(moduleSet);
    const primaryModule: RequestModule | 'MIXED' =
      modulesPresent.length > 1
        ? 'MIXED'
        : modulesPresent[0] || 'HEALTH';

    const newRequestsCount = uReqs.filter((r) => normalizeRequestStatus(r.status) === 'new').length;
    const inReviewRequestsCount = uReqs.filter(
      (r) => normalizeRequestStatus(r.status) === 'in_review'
    ).length;
    const inProgressRequestsCount = uReqs.filter(
      (r) => normalizeRequestStatus(r.status) === 'in_progress'
    ).length;
    const awaitingInfoRequestsCount = uReqs.filter(
      (r) => normalizeRequestStatus(r.status) === 'awaiting_info'
    ).length;
    const completedRequestsCount = uReqs.filter(
      (r) => normalizeRequestStatus(r.status) === 'completed'
    ).length;
    const archivedRequestsCount = uReqs.filter((r) => r.archived === true).length;
    const activeRequestsCount =
      newRequestsCount + inReviewRequestsCount + inProgressRequestsCount + awaitingInfoRequestsCount;

    // Active requested headcount: excludes completed requests unless user explicitly filtered to completed
    const activeRequestedHeadcount = uReqs.reduce((sum, r) => {
      const normalized = normalizeRequestStatus(r.status);
      const countsTowardNeed =
        filters.requestStatus !== 'ALL' ? true : normalized !== 'completed';
      return countsTowardNeed ? sum + Math.max(0, Number(r.headcount) || 0) : sum;
    }, 0);

    const openPositionsCount = uPos.length;

    const hasCustomTarget =
      filters.professionGroup === 'ALL' &&
      filters.module === 'ALL' &&
      typeof unitTargets[unitName] === 'number';
    const customTarget = hasCustomTarget ? unitTargets[unitName] : null;

    // Core rule:
    // If an official norm kadro target is explicitly set by the executive, use it (allowing negative surplus!).
    // Otherwise compute strictly from real records: current + open positions + active requested headcount.
    const neededCount =
      customTarget !== null
        ? customTarget
        : currentCount + openPositionsCount + activeRequestedHeadcount;

    const staffGap = neededCount - currentCount;
    const deficitCount = staffGap > 0 ? staffGap : 0;
    const surplusCount = staffGap < 0 ? Math.abs(staffGap) : 0;
    const gapStatus: UnitMetrics['gapStatus'] =
      staffGap > 0 ? 'deficit' : staffGap < 0 ? 'surplus' : 'balanced';

    const mobilityInCount = mobility.filter(
      (m) => m.toUnit === unitName && isDateInRange(m.date, bounds)
    ).length;
    const mobilityOutCount = mobility.filter(
      (m) => m.fromUnit === unitName && isDateInRange(m.date, bounds)
    ).length;

    const missingDataFlags: string[] = [];
    if (customTarget === null) {
      missingDataFlags.push('Resmi norm kadro hedefi tanımlanmamış (ihtiyaç = mevcut + açık pozisyon + aktif talep)');
    }
    if (requestsCoverage === 'unauthenticated') {
      missingDataFlags.push('Birim talepleri veritabanına erişim için oturum açılmadı');
    } else if (requestsCoverage === 'unit_own') {
      missingDataFlags.push('Yalnızca kullanıcının kendi oluşturduğu talepler dahil edildi');
    } else if (uReqs.length === 0) {
      missingDataFlags.push('Bu birim için kayıtlı personel talebi bulunmuyor');
    }
    if (currentCount === 0) {
      missingDataFlags.push('Kayıtlı aktif personel bulunmuyor');
    }

    return {
      unitName,
      modulesPresent,
      primaryModule,
      currentCount,
      healthCurrentCount,
      pathmatchCurrentCount,
      neededCount,
      targetSource: customTarget !== null ? 'custom_target' : 'computed_demand',
      customTarget,
      activeRequestedHeadcount,
      staffGap,
      deficitCount,
      surplusCount,
      gapStatus,
      openPositionsCount,
      totalRequestsCount: uReqs.length,
      activeRequestsCount,
      newRequestsCount,
      inReviewRequestsCount,
      inProgressRequestsCount,
      awaitingInfoRequestsCount,
      completedRequestsCount,
      archivedRequestsCount,
      mobilityInCount,
      mobilityOutCount,
      employees: dedupedEmps,
      openPositions: uPos,
      requests: uReqs,
      missingDataFlags,
    };
  });

  // Sort default by highest deficit first, then open positions, then unit name
  units.sort((a, b) => {
    if (b.staffGap !== a.staffGap) return b.staffGap - a.staffGap;
    if (b.openPositionsCount !== a.openPositionsCount) return b.openPositionsCount - a.openPositionsCount;
    return a.unitName.localeCompare(b.unitName, 'tr');
  });

  const totalCurrentStaff = units.reduce((s, u) => s + u.currentCount, 0);
  const totalNeededStaff = units.reduce((s, u) => s + u.neededCount, 0);
  const totalDeficit = units.reduce((s, u) => s + u.deficitCount, 0);
  const totalSurplus = units.reduce((s, u) => s + u.surplusCount, 0);
  const totalNetGap = totalNeededStaff - totalCurrentStaff;
  const totalOpenPositions = units.reduce((s, u) => s + u.openPositionsCount, 0);
  const totalRequests = units.reduce((s, u) => s + u.totalRequestsCount, 0);
  const totalActiveRequests = units.reduce((s, u) => s + u.activeRequestsCount, 0);
  const totalNewRequests = units.reduce((s, u) => s + u.newRequestsCount, 0);
  const totalInReviewRequests = units.reduce((s, u) => s + u.inReviewRequestsCount, 0);
  const totalInProgressRequests = units.reduce((s, u) => s + u.inProgressRequestsCount, 0);
  const totalAwaitingInfoRequests = units.reduce((s, u) => s + u.awaitingInfoRequestsCount, 0);
  const totalCompletedRequests = units.reduce((s, u) => s + u.completedRequestsCount, 0);
  const totalArchivedRequests = units.reduce((s, u) => s + u.archivedRequestsCount, 0);
  const deficitUnitsCount = units.filter((u) => u.gapStatus === 'deficit').length;
  const balancedUnitsCount = units.filter((u) => u.gapStatus === 'balanced').length;
  const surplusUnitsCount = units.filter((u) => u.gapStatus === 'surplus').length;
  const customTargetUnitsCount = units.filter((u) => u.targetSource === 'custom_target').length;

  const topDeficitUnits = units.filter((u) => u.deficitCount > 0).slice(0, 5);
  const pastMobilityTotal = mobility.filter((m) => isDateInRange(m.date, bounds)).length;

  const globalMissingDataNotes: string[] = [];
  if (requestsCoverage === 'unauthenticated') {
    globalMissingDataNotes.push(
      'Birim talep kayıtlarına erişmek için Google ile oturum açılmadı; hesaplamada talep sayısı 0 olarak yer aldı.'
    );
  } else if (requestsCoverage === 'unit_own') {
    globalMissingDataNotes.push(
      'Merkezi yönetim yetkisi olmadığı için yalnızca kendi oluşturduğunuz talepler dahil edildi; tüm kurum talepleri için yönetici oturumu gereklidir.'
    );
  } else if (requestsCoverage === 'error') {
    globalMissingDataNotes.push(
      'Birim talep veritabanına erişilirken geçici bir hata oluştu; talep metrikleri eksik olabilir.'
    );
  } else if (requests.length === 0) {
    globalMissingDataNotes.push(
      'Veritabanında henüz kayıtlı birim talebi bulunmuyor; personel açığı yalnızca açık pozisyonlar (ve tanımlı norm kadro hedefleri) üzerinden hesaplandı.'
    );
  }

  if (customTargetUnitsCount === 0) {
    globalMissingDataNotes.push(
      'Hiçbir birim için resmi norm kadro hedefi tanımlanmadığından ihtiyaç sayıları "Mevcut + Açık Pozisyon + Aktif Talep" formülüyle hesaplandı; fazla personel tespiti için birim detayından resmi kadro hedefi girebilirsiniz.'
    );
  }

  const doctorCount = employees.filter((e) => e.professionGroup === 'Doktor').length;
  if (doctorCount === 0) {
    globalMissingDataNotes.push(
      'Mevcut personel havuzunda kayıtlı doktor unvanlı çalışan bulunmuyor.'
    );
  }

  if (pastMobilityTotal === 0) {
    globalMissingDataNotes.push(
      'Seçili tarih aralığında geçmiş dönem iç transfer kaydı bulunmuyor.'
    );
  }

  return {
    units,
    summary: {
      totalUnits: units.length,
      totalCurrentStaff,
      totalNeededStaff,
      totalNetGap,
      totalDeficit,
      totalSurplus,
      totalOpenPositions,
      totalRequests,
      totalActiveRequests,
      totalNewRequests,
      totalInReviewRequests,
      totalInProgressRequests,
      totalAwaitingInfoRequests,
      totalCompletedRequests,
      totalArchivedRequests,
      deficitUnitsCount,
      balancedUnitsCount,
      surplusUnitsCount,
      customTargetUnitsCount,
      missingRequestCoverage: requestsCoverage !== 'admin_all',
      topDeficitUnits,
      pastMobilityTotal,
      globalMissingDataNotes,
    },
    allUnitNames,
  };
}
