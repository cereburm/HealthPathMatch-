export type RequestModule = 'HEALTH' | 'PATHMATCH';

export type RequestPriority = 'low' | 'medium' | 'high' | 'critical';

/**
 * New 5-stage central request tracking workflow (no approve/reject system):
 * 1. new           -> Yeni Talep
 * 2. in_review     -> İnceleniyor
 * 3. in_progress   -> İşleme Alındı
 * 4. awaiting_info -> Bilgi Bekleniyor
 * 5. completed     -> Tamamlandı
 */
export type RequestStatus =
  | 'new'
  | 'in_review'
  | 'in_progress'
  | 'awaiting_info'
  | 'completed';

export const REQUEST_WORKFLOW_STEPS: RequestStatus[] = [
  'new',
  'in_review',
  'in_progress',
  'awaiting_info',
  'completed',
];

export type LegacyRequestStatus =
  | RequestStatus
  | 'pending'
  | 'info_requested'
  | 'approved'
  | 'rejected';

/**
 * Maps legacy stored statuses cleanly into the 5-stage workflow without
 * deleting or losing any existing Firestore records.
 */
export function normalizeRequestStatus(raw: string | undefined | null): RequestStatus {
  switch (raw) {
    case 'new':
    case 'pending':
      return 'new';
    case 'in_review':
      return 'in_review';
    case 'in_progress':
    case 'approved':
      return 'in_progress';
    case 'awaiting_info':
    case 'info_requested':
      return 'awaiting_info';
    case 'completed':
    case 'rejected':
      return 'completed';
    default:
      return 'new';
  }
}

export type RequestHistoryAction =
  | 'created'
  | 'moved_to_new'
  | 'moved_to_review'
  | 'moved_to_progress'
  | 'info_requested'
  | 'info_provided'
  | 'completed'
  | 'note_added'
  | 'archived'
  | 'unarchived'
  | 'attachment_added';

export type UserRole = 'unit_user' | 'admin';

export interface UserProfile {
  uid: string;
  displayName: string;
  unitName: string;
  title?: string;
  role: UserRole;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivate {
  uid: string;
  email: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminRecord {
  uid: string;
  grantedByUid: string;
  createdAt?: unknown;
}

export interface UnitRequest {
  id: string;
  requestNumber: string;
  unitName: string;
  requesterName: string;
  requesterUid: string;
  requestDate: string; // YYYY-MM-DD
  module: RequestModule;
  category: string;
  title: string;
  neededResource: string;
  headcount: number;
  justification: string;
  priority: RequestPriority;
  desiredDate: string; // YYYY-MM-DD
  status: RequestStatus;
  rawStatus?: string; // Original DB status when reading legacy records
  adminNote: string;
  archived?: boolean;
  archivedAt?: unknown;
  archivedByUid?: string;
  archivedByName?: string;
  attachmentCount: number;
  attachmentNames: string[];
  lastUpdatedByUid: string;
  lastUpdatedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RequestHistoryEvent {
  id: string;
  requestId: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: RequestHistoryAction | string;
  fromStatus: 'none' | LegacyRequestStatus;
  toStatus: LegacyRequestStatus;
  note: string;
  createdAt?: unknown;
}

export interface RequestAttachment {
  id: string;
  requestId: string;
  fileName: string;
  mimeType: AllowedMimeType;
  sizeBytes: number;
  contentBase64: string;
  uploadedByUid: string;
  createdAt?: unknown;
}

export interface PendingAttachmentUpload {
  fileName: string;
  mimeType: AllowedMimeType;
  sizeBytes: number;
  contentBase64: string;
}

// -----------------------------------------------------------------------------
// Validation constants synced verbatim with firebase-blueprint.json & rules
// -----------------------------------------------------------------------------
export const VALIDATION_LIMITS = {
  DISPLAY_NAME_MIN: 2,
  DISPLAY_NAME_MAX: 120,
  UNIT_NAME_MIN: 2,
  UNIT_NAME_MAX: 120,
  TITLE_MIN: 3,
  TITLE_MAX: 160,
  NEEDED_RESOURCE_MIN: 2,
  NEEDED_RESOURCE_MAX: 160,
  JUSTIFICATION_MIN: 10,
  JUSTIFICATION_MAX: 3000,
  ADMIN_NOTE_MAX: 1000,
  HISTORY_NOTE_MAX: 1500,
  HEADCOUNT_MIN: 0,
  HEADCOUNT_MAX: 500,
  MAX_ATTACHMENTS: 3,
  MAX_ATTACHMENT_BYTES: 512000, // 500 KB per file
  MAX_BASE64_LENGTH: 700000,
  FILENAME_MAX: 180,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  REQUEST_NUMBER_PATTERN: /^HPM-[0-9]{6}-[A-Z0-9]{6}$/,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
} as const;

export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export const ALLOWED_FILE_EXTENSIONS = '.pdf,.png,.jpg,.jpeg,.txt,.csv,.docx,.xlsx';

// -----------------------------------------------------------------------------
// Exact Required Module Categories
// -----------------------------------------------------------------------------
export const MODULE_CATEGORIES: Record<RequestModule, string[]> = {
  HEALTH: [
    'Doktor ihtiyacı',
    'Hemşire ihtiyacı',
    'Sağlık personeli ihtiyacı',
    'Yeni pozisyon talebi',
    'Personel değişikliği',
    'Yetkinlik ihtiyacı',
  ],
  PATHMATCH: [
    'İç aday talebi',
    'Departmanlar arası personel talebi',
    'Terfi adayı talebi',
    'Kariyer gelişim talebi',
    'Eğitim ihtiyacı',
    'Yetkinlik geliştirme talebi',
  ],
};

export const DEFAULT_UNITS: string[] = [
  'Genel Yoğun Bakım',
  'Acil Tıp Kliniği',
  'Ameliyathane Hizmetleri',
  'Kalp ve Damar Cerrahisi',
  'Biyomedikal & Mühendislik',
  'Hasta Hizmetleri',
  'İnsan Kaynakları & Eğitim',
  'Bilgi Teknolojileri & Veri Analitiği',
  'Operasyon & Kalite Yönetimi',
  'Eczane & Klinik Destek',
];

export const PRIORITY_META: Record<
  RequestPriority,
  { label: string; rank: number; bg: string; text: string; border: string; dot: string }
> = {
  critical: {
    label: 'Kritik',
    rank: 4,
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200',
    dot: 'bg-rose-500',
  },
  high: {
    label: 'Yüksek',
    rank: 3,
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    dot: 'bg-amber-500',
  },
  medium: {
    label: 'Orta',
    rank: 2,
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    border: 'border-blue-200',
    dot: 'bg-blue-500',
  },
  low: {
    label: 'Düşük',
    rank: 1,
    bg: 'bg-slate-100',
    text: 'text-slate-600',
    border: 'border-slate-200',
    dot: 'bg-slate-400',
  },
};

export const STATUS_META: Record<
  RequestStatus,
  {
    step: number;
    label: string;
    shortLabel: string;
    bg: string;
    text: string;
    border: string;
    dot: string;
    chartColor: string;
  }
> = {
  new: {
    step: 1,
    label: 'Yeni Talep',
    shortLabel: 'Yeni',
    bg: 'bg-sky-50',
    text: 'text-sky-800',
    border: 'border-sky-200',
    dot: 'bg-sky-500',
    chartColor: '#0284c7',
  },
  in_review: {
    step: 2,
    label: 'İnceleniyor',
    shortLabel: 'İnceleniyor',
    bg: 'bg-indigo-50',
    text: 'text-indigo-800',
    border: 'border-indigo-200',
    dot: 'bg-indigo-500',
    chartColor: '#4f46e5',
  },
  in_progress: {
    step: 3,
    label: 'İşleme Alındı',
    shortLabel: 'İşlemde',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    dot: 'bg-amber-500',
    chartColor: '#d97706',
  },
  awaiting_info: {
    step: 4,
    label: 'Bilgi Bekleniyor',
    shortLabel: 'Bilgi Bek.',
    bg: 'bg-purple-50',
    text: 'text-purple-800',
    border: 'border-purple-200',
    dot: 'bg-purple-500',
    chartColor: '#7c3aed',
  },
  completed: {
    step: 5,
    label: 'Tamamlandı',
    shortLabel: 'Tamamlandı',
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-200',
    dot: 'bg-emerald-500',
    chartColor: '#059669',
  },
};

export const STATUS_TO_HISTORY_ACTION: Record<RequestStatus, RequestHistoryAction> = {
  new: 'moved_to_new',
  in_review: 'moved_to_review',
  in_progress: 'moved_to_progress',
  awaiting_info: 'info_requested',
  completed: 'completed',
};

export const HISTORY_ACTION_LABELS: Record<string, string> = {
  created: 'Yeni Talep Oluşturuldu',
  moved_to_new: 'Yeni Talep Aşamasına Alındı',
  moved_to_review: 'İncelemeye Alındı',
  moved_to_progress: 'İşleme Alındı',
  info_requested: 'Ek Bilgi İstendi',
  info_provided: 'Ek Bilgi Paylaşıldı',
  completed: 'Talep Tamamlandı',
  note_added: 'Açıklama / Not Eklendi',
  archived: 'Arşive Kaldırıldı',
  unarchived: 'Arşivden Çıkarıldı',
  attachment_added: 'Ek Dosya Yüklendi',
  // Legacy neutral labels for historical audit records
  approved: 'Durum Güncellendi (Önceki Kayıt)',
  rejected: 'Süreç Sonlandırıldı (Önceki Kayıt)',
};

export function getStatusLabel(status: string | undefined | null): string {
  const normalized = normalizeRequestStatus(status);
  return STATUS_META[normalized].label;
}

export function formatFirestoreTimestamp(ts: unknown): string {
  if (!ts) return 'Şimdi';
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toDate' in ts &&
    typeof (ts as { toDate: () => Date }).toDate === 'function'
  ) {
    const d = (ts as { toDate: () => Date }).toDate();
    return d.toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  if (ts instanceof Date) {
    return ts.toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return String(ts);
}
