import { RequestModule, RequestStatus, UnitRequest } from '../requests/types';

export type ModuleFilter = 'ALL' | RequestModule;
export type DatePreset = 'ALL' | '30D' | '90D' | '6M' | 'CUSTOM';
export type UnitStatusFilter = 'ALL' | 'deficit' | 'balanced' | 'surplus';
export type ProfessionGroup =
  | 'ALL'
  | 'Hemşire'
  | 'Doktor'
  | 'Paramedik / Acil Sağlık'
  | 'Biyomedikal & Teknik'
  | 'Hasta Hizmetleri & Destek'
  | 'Veri & Teknoloji'
  | 'İK, Finans & Operasyon';

export const PROFESSION_GROUPS: Exclude<ProfessionGroup, 'ALL'>[] = [
  'Hemşire',
  'Doktor',
  'Paramedik / Acil Sağlık',
  'Biyomedikal & Teknik',
  'Hasta Hizmetleri & Destek',
  'Veri & Teknoloji',
  'İK, Finans & Operasyon',
];

export interface UnifiedEmployeeRecord {
  uniqueKey: string; // `${module}:${id}` to strictly prevent double counting
  id: string;
  module: RequestModule;
  name: string;
  title: string;
  rawDepartment: string;
  unitName: string;
  professionGroup: Exclude<ProfessionGroup, 'ALL'>;
  experienceYears: number;
  status: string;
}

export interface UnifiedPositionRecord {
  uniqueKey: string;
  id: string;
  module: RequestModule;
  title: string;
  rawDepartment: string;
  unitName: string;
  professionGroup: Exclude<ProfessionGroup, 'ALL'>;
  openDate: string; // YYYY-MM-DD
  status: string;
  isOpen: boolean;
}

export interface HistoricalMobilityItem {
  id: string;
  employeeName: string;
  fromUnit: string;
  toUnit: string;
  fromRole: string;
  toRole: string;
  date: string; // YYYY-MM-DD
  matchScore: number;
}

export type RequestsCoverageStatus =
  | 'admin_all'
  | 'unit_own'
  | 'unauthenticated'
  | 'error';

export interface UnitTargetMap {
  [unitName: string]: number;
}

export interface UnitAnalysisFilters {
  module: ModuleFilter;
  unitName: string; // 'ALL' or canonical unit name
  professionGroup: ProfessionGroup;
  requestStatus: 'ALL' | RequestStatus;
  datePreset: DatePreset;
  customStartDate: string; // YYYY-MM-DD
  customEndDate: string; // YYYY-MM-DD
}

export interface UnitMetrics {
  unitName: string;
  modulesPresent: RequestModule[];
  primaryModule: RequestModule | 'MIXED';
  currentCount: number;
  healthCurrentCount: number;
  pathmatchCurrentCount: number;
  neededCount: number;
  targetSource: 'custom_target' | 'computed_demand';
  customTarget: number | null;
  activeRequestedHeadcount: number;
  staffGap: number; // neededCount - currentCount (can be negative!)
  deficitCount: number; // Math.max(0, staffGap)
  surplusCount: number; // staffGap < 0 ? Math.abs(staffGap) : 0
  gapStatus: 'deficit' | 'balanced' | 'surplus';
  openPositionsCount: number;
  totalRequestsCount: number;
  activeRequestsCount: number; // new + in_review + in_progress + awaiting_info
  newRequestsCount: number; // 1. Yeni Talep
  inReviewRequestsCount: number; // 2. İnceleniyor
  inProgressRequestsCount: number; // 3. İşleme Alındı
  awaitingInfoRequestsCount: number; // 4. Bilgi Bekleniyor
  completedRequestsCount: number; // 5. Tamamlandı
  archivedRequestsCount: number; // Arşivlenen
  mobilityInCount: number;
  mobilityOutCount: number;
  employees: UnifiedEmployeeRecord[];
  openPositions: UnifiedPositionRecord[];
  requests: UnitRequest[];
  missingDataFlags: string[];
}

export interface InstitutionSummary {
  totalUnits: number;
  totalCurrentStaff: number;
  totalNeededStaff: number;
  totalNetGap: number; // totalNeededStaff - totalCurrentStaff
  totalDeficit: number; // sum of positive unit deficits
  totalSurplus: number; // sum of surplus staff from units with negative gap
  totalOpenPositions: number;
  totalRequests: number;
  totalActiveRequests: number;
  totalNewRequests: number;
  totalInReviewRequests: number;
  totalInProgressRequests: number;
  totalAwaitingInfoRequests: number;
  totalCompletedRequests: number;
  totalArchivedRequests: number;
  deficitUnitsCount: number;
  balancedUnitsCount: number;
  surplusUnitsCount: number;
  customTargetUnitsCount: number;
  missingRequestCoverage: boolean;
  topDeficitUnits: UnitMetrics[];
  pastMobilityTotal: number;
  globalMissingDataNotes: string[];
}

export interface AiUnitAnalysisResponse {
  executiveSummary: string;
  priorityUnits: Array<{
    unitName: string;
    priorityLevel: 'Kritik' | 'Yüksek' | 'Orta';
    reason: string;
    recommendedAction: string;
  }>;
  comparativeInsights: string[];
  historicalComparison: string;
  missingDataNotices: string[];
  dataSufficiency: 'Yeterli' | 'Kısmi' | 'Yetersiz';
  generatedAt: string;
}
