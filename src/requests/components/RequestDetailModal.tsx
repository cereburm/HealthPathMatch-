import React, { useEffect, useState, useRef } from 'react';
import {
  X,
  Building2,
  Calendar,
  UserCheck,
  Paperclip,
  Download,
  History,
  CheckCircle2,
  MessageSquareWarning,
  SearchCheck,
  Send,
  AlertCircle,
  UploadCloud,
  Inbox,
  Wrench,
  StickyNote,
  Archive,
  ArchiveRestore,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  ALLOWED_FILE_EXTENSIONS,
  formatFirestoreTimestamp,
  getStatusLabel,
  HISTORY_ACTION_LABELS,
  PRIORITY_META,
  REQUEST_WORKFLOW_STEPS,
  RequestAttachment,
  RequestHistoryEvent,
  RequestStatus,
  STATUS_META,
  UnitRequest,
  UserProfile,
  VALIDATION_LIMITS,
} from '../types';
import {
  addAttachmentToExistingRequest,
  adminAddRequestNote,
  adminSetRequestArchived,
  adminTransitionRequestStatus,
  downloadAttachmentSafely,
  getRequestAttachments,
  getRequestHistory,
  readFileAsPendingAttachment,
  unitSubmitAdditionalInfo,
} from '../requestService';

interface RequestDetailModalProps {
  request: UnitRequest;
  user: User;
  profile: UserProfile;
  isAdmin: boolean;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

const STEP_ICON: Record<RequestStatus, React.ReactNode> = {
  new: <Inbox className="w-3.5 h-3.5" />,
  in_review: <SearchCheck className="w-3.5 h-3.5" />,
  in_progress: <Wrench className="w-3.5 h-3.5" />,
  awaiting_info: <MessageSquareWarning className="w-3.5 h-3.5" />,
  completed: <CheckCircle2 className="w-3.5 h-3.5" />,
};

const STEP_BUTTON_STYLES: Record<RequestStatus, { active: string; idle: string }> = {
  new: {
    active: 'bg-sky-600 text-white ring-2 ring-sky-300',
    idle: 'bg-sky-900/60 hover:bg-sky-600 text-sky-100 border border-sky-700',
  },
  in_review: {
    active: 'bg-indigo-600 text-white ring-2 ring-indigo-300',
    idle: 'bg-indigo-900/60 hover:bg-indigo-600 text-indigo-100 border border-indigo-700',
  },
  in_progress: {
    active: 'bg-amber-600 text-white ring-2 ring-amber-300',
    idle: 'bg-amber-900/60 hover:bg-amber-600 text-amber-100 border border-amber-700',
  },
  awaiting_info: {
    active: 'bg-purple-600 text-white ring-2 ring-purple-300',
    idle: 'bg-purple-900/60 hover:bg-purple-600 text-purple-100 border border-purple-700',
  },
  completed: {
    active: 'bg-emerald-600 text-white ring-2 ring-emerald-300',
    idle: 'bg-emerald-900/60 hover:bg-emerald-600 text-emerald-100 border border-emerald-700',
  },
};

export const RequestDetailModal: React.FC<RequestDetailModalProps> = ({
  request,
  user,
  profile,
  isAdmin,
  onClose,
  onUpdated,
}) => {
  const [history, setHistory] = useState<RequestHistoryEvent[]>([]);
  const [attachments, setAttachments] = useState<RequestAttachment[]>([]);
  const [loadingSub, setLoadingSub] = useState(true);

  const [adminNote, setAdminNote] = useState('');
  const [infoReply, setInfoReply] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadDetails = async () => {
    setLoadingSub(true);
    try {
      const [histData, attData] = await Promise.all([
        getRequestHistory(request.id),
        request.attachmentCount > 0 ? getRequestAttachments(request.id) : Promise.resolve([]),
      ]);
      setHistory(histData);
      setAttachments(attData);
    } catch (err) {
      console.error('Talep detayları yüklenemedi:', err);
      setActionError('Geçmiş veya ek belgeler yüklenirken bir sorun oluştu.');
    } finally {
      setLoadingSub(false);
    }
  };

  useEffect(() => {
    void loadDetails();
  }, [request.id, request.attachmentCount]);

  const handleStatusChange = async (toStatus: RequestStatus) => {
    setActionError(null);
    setActionSuccess(null);
    setBusyAction(true);
    try {
      await adminTransitionRequestStatus(request, user, profile, toStatus, adminNote);
      setAdminNote('');
      setActionSuccess(`Talep durumu güncellendi: ${STATUS_META[toStatus].label}`);
      await onUpdated();
      await loadDetails();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Durum güncellenemedi.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddNote = async () => {
    setActionError(null);
    setActionSuccess(null);
    setBusyAction(true);
    try {
      await adminAddRequestNote(request, user, profile, adminNote);
      setAdminNote('');
      setActionSuccess('Açıklama ve yönetim notu kaydedildi.');
      await onUpdated();
      await loadDetails();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Not kaydedilemedi.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleArchive = async (nextArchived: boolean) => {
    setActionError(null);
    setActionSuccess(null);
    setBusyAction(true);
    try {
      await adminSetRequestArchived(request, user, profile, nextArchived, adminNote);
      setAdminNote('');
      setActionSuccess(
        nextArchived
          ? 'Tamamlanan talep arşive kaldırıldı.'
          : 'Talep arşivden çıkarılarak geçmiş listesine geri alındı.'
      );
      await onUpdated();
      await loadDetails();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Arşiv işlemi tamamlanamadı.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleProvideInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    setBusyAction(true);
    try {
      await unitSubmitAdditionalInfo(request, user, profile, infoReply);
      setInfoReply('');
      setActionSuccess('Ek bilgileriniz kaydedildi ve talep tekrar incelemeye alındı.');
      await onUpdated();
      await loadDetails();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Ek bilgi gönderilemedi.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddAttachment = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setActionError(null);
    setActionSuccess(null);
    setBusyAction(true);
    try {
      const parsed = await readFileAsPendingAttachment(files[0]);
      await addAttachmentToExistingRequest(request, user, profile, parsed);
      setActionSuccess(`Ek belge yüklendi: ${parsed.fileName}`);
      await onUpdated();
      await loadDetails();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Ek dosya yüklenemedi.');
    } finally {
      setBusyAction(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const statusMeta = STATUS_META[request.status];
  const priorityMeta = PRIORITY_META[request.priority];
  const isOwner = request.requesterUid === user.uid;
  const canOwnerUploadAttachment =
    isOwner &&
    !request.archived &&
    (request.status === 'new' ||
      request.status === 'awaiting_info' ||
      request.status === 'in_review') &&
    request.attachmentCount < VALIDATION_LIMITS.MAX_ATTACHMENTS;

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white w-full max-w-4xl rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-slate-900 text-white flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-cyan-300">
                {request.requestNumber}
              </span>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                  request.module === 'HEALTH'
                    ? 'bg-blue-600 text-white'
                    : 'bg-emerald-600 text-white'
                }`}
              >
                {request.module}
              </span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${statusMeta.bg} ${statusMeta.text} ${statusMeta.border}`}
              >
                {statusMeta.step}. {statusMeta.label}
              </span>
              {request.archived && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-700 text-slate-200 border border-slate-600">
                  <Archive className="w-3 h-3" />
                  Arşivlendi
                </span>
              )}
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${priorityMeta.bg} ${priorityMeta.text} ${priorityMeta.border}`}
              >
                {priorityMeta.label} Öncelik
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold leading-snug truncate">
              {request.title}
            </h2>
            <p className="text-xs text-slate-300">{request.category}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* 5-Stage Tracking Progress Bar */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {REQUEST_WORKFLOW_STEPS.map((st) => {
                const meta = STATUS_META[st];
                const isCurrent = request.status === st;
                const isPast = meta.step < statusMeta.step && request.status !== 'awaiting_info';
                return (
                  <div
                    key={st}
                    className={`rounded-lg border px-2.5 py-2 flex items-center gap-2 text-[11px] font-bold transition-colors ${
                      isCurrent
                        ? `${meta.bg} ${meta.text} ${meta.border} ring-1 ring-slate-900/10`
                        : isPast
                        ? 'bg-emerald-50/70 text-emerald-700 border-emerald-200'
                        : 'bg-white text-slate-400 border-slate-200'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center shrink-0 ${
                        isCurrent
                          ? `${meta.dot} text-white`
                          : isPast
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      {meta.step}
                    </span>
                    <span className="truncate">{meta.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {actionError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}
          {actionSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{actionSuccess}</span>
            </div>
          )}

          {/* Metadata grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
                <Building2 className="w-3 h-3" />
                <span>Birim</span>
              </div>
              <div className="font-bold text-slate-900 mt-1">{request.unitName}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
                <UserCheck className="w-3 h-3" />
                <span>Talep Eden</span>
              </div>
              <div className="font-bold text-slate-900 mt-1">{request.requesterName}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                <span>Talep Tarihi</span>
              </div>
              <div className="font-mono font-bold text-slate-900 mt-1">{request.requestDate}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                <span>İstenen Tarih</span>
              </div>
              <div className="font-mono font-bold text-slate-900 mt-1">{request.desiredDate}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-white border border-slate-200">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                İhtiyaç Duyulan Personel / Hizmet
              </div>
              <div className="font-semibold text-slate-900 mt-1">{request.neededResource}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-white border border-slate-200">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Talep Edilen Kişi Sayısı
              </div>
              <div className="font-mono font-bold text-slate-900 mt-1">
                {request.headcount > 0 ? `${request.headcount} Kişi` : 'Belirtilmedi / Hizmet Talebi'}
              </div>
            </div>
          </div>

          {/* Justification */}
          <div className="space-y-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Gerekçe ve Detaylı Açıklama
            </h3>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 whitespace-pre-line leading-relaxed">
              {request.justification}
            </div>
          </div>

          {/* Latest manager note */}
          {request.adminNote && (
            <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 space-y-1">
              <div className="text-[11px] font-bold text-indigo-900">
                Merkezi Yönetim Notu
              </div>
              <p className="text-xs text-indigo-800 whitespace-pre-line leading-relaxed">
                {request.adminNote}
              </p>
            </div>
          )}

          {/* Attachments */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5" />
                <span>Ek Belgeler ({request.attachmentCount})</span>
              </h3>
              {canOwnerUploadAttachment && (
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ALLOWED_FILE_EXTENSIONS}
                    className="hidden"
                    onChange={(e) => void handleAddAttachment(e.target.files)}
                  />
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Belge Ekle</span>
                  </button>
                </div>
              )}
            </div>

            {request.attachmentCount === 0 ? (
              <div className="text-xs text-slate-400 italic p-3 rounded-xl border border-dashed border-slate-200">
                Bu talebe eklenmiş dosya bulunmuyor.
              </div>
            ) : loadingSub ? (
              <div className="text-xs text-slate-400">Belgeler yükleniyor...</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800 truncate">{att.fileName}</div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {(att.sizeBytes / 1024).toFixed(1)} KB
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadAttachmentSafely(att)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-[11px] cursor-pointer shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>İndir</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Central Tracking Management Panel (Admin only) */}
          {isAdmin && (
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 text-white space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
                  Merkezi Talep Takip ve Yönetim Paneli
                </div>
                <span className="text-[11px] text-slate-400">
                  Mevcut aşama: <strong className="text-white">{statusMeta.label}</strong>
                </span>
              </div>

              <textarea
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                maxLength={VALIDATION_LIMITS.ADMIN_NOTE_MAX}
                rows={3}
                placeholder="Süreç açıklaması, yönlendirme veya birimden istenen ek bilgi notu... (Bilgi Bekleniyor aşaması ve not ekleme için zorunludur)"
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />

              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-400">Talep Aşamasını Güncelle</div>
                <div className="flex flex-wrap gap-2">
                  {REQUEST_WORKFLOW_STEPS.map((st) => {
                    const meta = STATUS_META[st];
                    const isCurrent = request.status === st;
                    const styles = STEP_BUTTON_STYLES[st];
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={busyAction || isCurrent}
                        onClick={() => void handleStatusChange(st)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer disabled:opacity-55 disabled:cursor-default ${
                          isCurrent ? styles.active : styles.idle
                        }`}
                      >
                        {STEP_ICON[st]}
                        <span>
                          {meta.step}. {meta.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={busyAction || adminNote.trim().length < 3}
                  onClick={() => void handleAddNote()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <StickyNote className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Açıklama / Not Ekle</span>
                </button>

                {request.status === 'completed' && !request.archived && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleToggleArchive(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-white text-slate-900 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>Arşive Kaldır</span>
                  </button>
                )}

                {request.archived && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleToggleArchive(false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <ArchiveRestore className="w-3.5 h-3.5" />
                    <span>Arşivden Çıkar</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Unit User Additional Info Response Panel */}
          {!isAdmin && isOwner && request.status === 'awaiting_info' && !request.archived && (
            <form
              onSubmit={(e) => void handleProvideInfo(e)}
              className="p-4 rounded-2xl bg-purple-50 border border-purple-200 space-y-3"
            >
              <div className="text-xs font-bold text-purple-900 flex items-center gap-1.5">
                <MessageSquareWarning className="w-4 h-4" />
                <span>Merkezi Yönetim Ek Bilgi Bekliyor</span>
              </div>
              <textarea
                value={infoReply}
                onChange={(e) => setInfoReply(e.target.value)}
                rows={3}
                maxLength={VALIDATION_LIMITS.HISTORY_NOTE_MAX}
                placeholder="İstenen ek bilgileri ve açıklamalarınızı buraya yazarak talebi yeniden incelemeye gönderin..."
                className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-purple-200 text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-400"
                required
              />
              <button
                type="submit"
                disabled={busyAction}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-purple-700 hover:bg-purple-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Ek Bilgiyi Gönder ve İncelemeye Al</span>
              </button>
            </form>
          )}

          {/* Audit History Timeline */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" />
              <span>Durum ve İşlem Geçmişi ({history.length})</span>
            </h3>

            {loadingSub ? (
              <div className="text-xs text-slate-400">Geçmiş yükleniyor...</div>
            ) : (
              <div className="space-y-2.5 border-l-2 border-slate-200 pl-4 ml-1.5">
                {history.map((evt) => (
                  <div
                    key={evt.id}
                    className="relative bg-white border border-slate-200 rounded-xl p-3 text-xs space-y-1"
                  >
                    <span className="absolute -left-[22px] top-3.5 w-2.5 h-2.5 rounded-full bg-indigo-600 ring-4 ring-white" />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">
                          {HISTORY_ACTION_LABELS[evt.action] || 'İşlem Kaydı'}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                            evt.actorRole === 'admin'
                              ? 'bg-slate-900 text-white'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {evt.actorRole === 'admin' ? 'Merkezi Yönetim' : 'Birim Yetkilisi'}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">
                        {formatFirestoreTimestamp(evt.createdAt)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      <span className="font-semibold text-slate-800">{evt.actorName}</span>
                      {evt.fromStatus !== 'none' && evt.fromStatus !== evt.toStatus && (
                        <span>
                          {' '}
                          · {getStatusLabel(evt.fromStatus)} →{' '}
                          <strong className="text-slate-900">
                            {getStatusLabel(evt.toStatus)}
                          </strong>
                        </span>
                      )}
                    </div>
                    {evt.note && (
                      <p className="text-xs text-slate-700 bg-slate-50 rounded-lg px-2.5 py-1.5 mt-1">
                        {evt.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
