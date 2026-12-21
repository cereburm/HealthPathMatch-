import React, { useState, useRef } from 'react';
import {
  BriefcaseBusiness,
  Building2,
  Calendar,
  FileUp,
  HeartPulse,
  Paperclip,
  Send,
  Trash2,
  UserCheck,
  AlertCircle,
  CheckCircle2,
  Users,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  ALLOWED_FILE_EXTENSIONS,
  DEFAULT_UNITS,
  MODULE_CATEGORIES,
  PendingAttachmentUpload,
  PRIORITY_META,
  RequestModule,
  RequestPriority,
  UnitRequest,
  UserProfile,
  VALIDATION_LIMITS,
} from '../types';
import { createUnitRequest, readFileAsPendingAttachment } from '../requestService';

interface UnitRequestFormProps {
  user: User;
  profile: UserProfile;
  onCreated: (request: UnitRequest) => void;
}

function getTodayIso(): string {
  return new Date().toISOString().split('T')[0];
}

function getDefaultDesiredDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  return d.toISOString().split('T')[0];
}

export const UnitRequestForm: React.FC<UnitRequestFormProps> = ({ user, profile, onCreated }) => {
  const isCustomInitialUnit = !DEFAULT_UNITS.includes(profile.unitName);
  const [unitSelect, setUnitSelect] = useState(
    isCustomInitialUnit ? '__custom__' : profile.unitName
  );
  const [customUnitName, setCustomUnitName] = useState(
    isCustomInitialUnit ? profile.unitName : ''
  );
  const [requesterName, setRequesterName] = useState(profile.displayName);
  const [requestDate] = useState(getTodayIso());
  const [module, setModule] = useState<RequestModule>('HEALTH');
  const [category, setCategory] = useState(MODULE_CATEGORIES.HEALTH[0]);
  const [title, setTitle] = useState('');
  const [neededResource, setNeededResource] = useState('');
  const [headcount, setHeadcount] = useState<string>('1');
  const [justification, setJustification] = useState('');
  const [priority, setPriority] = useState<RequestPriority>('high');
  const [desiredDate, setDesiredDate] = useState(getDefaultDesiredDate());
  const [attachments, setAttachments] = useState<PendingAttachmentUpload[]>([]);

  const [fileError, setFileError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdBanner, setCreatedBanner] = useState<UnitRequest | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleModuleChange = (nextModule: RequestModule) => {
    setModule(nextModule);
    setCategory(MODULE_CATEGORIES[nextModule][0]);
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setFileError(null);

    const remaining = VALIDATION_LIMITS.MAX_ATTACHMENTS - attachments.length;
    if (remaining <= 0) {
      setFileError(`En fazla ${VALIDATION_LIMITS.MAX_ATTACHMENTS} ek dosya yükleyebilirsiniz.`);
      return;
    }

    const incomingFiles = Array.from(fileList).slice(0, remaining);
    const loaded: PendingAttachmentUpload[] = [];
    for (const f of incomingFiles) {
      try {
        const parsed = await readFileAsPendingAttachment(f);
        loaded.push(parsed);
      } catch (err) {
        setFileError(err instanceof Error ? err.message : 'Dosya eklenemedi.');
      }
    }

    if (loaded.length > 0) {
      setAttachments((prev) => [...prev, ...loaded]);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removeAttachment = (idx: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== idx));
    setFileError(null);
  };

  const resolvedUnitName = unitSelect === '__custom__' ? customUnitName.trim() : unitSelect;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setCreatedBanner(null);

    if (resolvedUnitName.length < VALIDATION_LIMITS.UNIT_NAME_MIN) {
      setSubmitError('Lütfen geçerli bir birim adı seçin veya yazın.');
      return;
    }
    if (requesterName.trim().length < VALIDATION_LIMITS.DISPLAY_NAME_MIN) {
      setSubmitError('Talep oluşturan yetkili adı en az 2 karakter olmalıdır.');
      return;
    }
    if (title.trim().length < VALIDATION_LIMITS.TITLE_MIN) {
      setSubmitError('Talep başlığı en az 3 karakter olmalıdır.');
      return;
    }
    if (neededResource.trim().length < VALIDATION_LIMITS.NEEDED_RESOURCE_MIN) {
      setSubmitError('İhtiyaç duyulan personel veya hizmet alanını doldurun.');
      return;
    }
    if (justification.trim().length < VALIDATION_LIMITS.JUSTIFICATION_MIN) {
      setSubmitError('Gerekçe ve detaylı açıklama en az 10 karakter olmalıdır.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createUnitRequest(user, profile, {
        unitName: resolvedUnitName,
        requesterName: requesterName.trim(),
        requestDate,
        module,
        category,
        title: title.trim(),
        neededResource: neededResource.trim(),
        headcount: headcount === '' ? 0 : Math.max(0, Math.min(500, Math.round(Number(headcount)))),
        justification: justification.trim(),
        priority,
        desiredDate,
        attachments,
      });

      setCreatedBanner(created);
      setTitle('');
      setNeededResource('');
      setHeadcount('1');
      setJustification('');
      setAttachments([]);
      setPriority('high');
      setDesiredDate(getDefaultDesiredDate());
      onCreated(created);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Talep kaydedilemedi.';
      setSubmitError(
        msg.includes('Missing or insufficient permissions')
          ? 'Talep oluşturmak için doğrulanmış bir oturum gereklidir.'
          : msg
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {createdBanner && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="text-xs text-emerald-900 space-y-1">
            <div className="font-bold">
              Talebiniz başarıyla merkezi yönetime iletildi.
            </div>
            <div>
              Talep Numarası:{' '}
              <span className="font-mono font-bold bg-white px-2 py-0.5 rounded border border-emerald-200">
                {createdBanner.requestNumber}
              </span>
            </div>
          </div>
        </div>
      )}

      {submitError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-800">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Section 1: Module Selection */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">1. Talep Modülü ve Kategori</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Talebin bağlı olduğu modülü seçtiğinizde ilgili kategoriler otomatik listelenir.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleModuleChange('HEALTH')}
            className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
              module === 'HEALTH'
                ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                module === 'HEALTH' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              <HeartPulse className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">HEALTH</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Doktor, hemşire, sağlık personeli, yeni pozisyon ve yetkinlik talepleri
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleModuleChange('PATHMATCH')}
            className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
              module === 'PATHMATCH'
                ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                module === 'PATHMATCH' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              <BriefcaseBusiness className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">PATHMATCH</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                İç aday, departmanlar arası geçiş, terfi, eğitim ve kariyer gelişim talepleri
              </div>
            </div>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">
              Talep Kategorisi *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            >
              {MODULE_CATEGORIES[module].map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">
              Öncelik Seviyesi *
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {(['low', 'medium', 'high', 'critical'] as RequestPriority[]).map((p) => {
                const meta = PRIORITY_META[p];
                const active = priority === p;
                return (
                  <button
                    type="button"
                    key={p}
                    onClick={() => setPriority(p)}
                    className={`py-2 px-2 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                      active
                        ? `${meta.bg} ${meta.text} ${meta.border} ring-1 ring-current`
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Unit & Requester Metadata */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">2. Birim ve Yetkili Bilgileri</h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-slate-400" />
              <span>Birim Adı *</span>
            </label>
            <select
              value={unitSelect}
              onChange={(e) => setUnitSelect(e.target.value)}
              className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            >
              {DEFAULT_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
              <option value="__custom__">Diğer birim (elle gir)</option>
            </select>
            {unitSelect === '__custom__' && (
              <input
                type="text"
                value={customUnitName}
                onChange={(e) => setCustomUnitName(e.target.value)}
                maxLength={VALIDATION_LIMITS.UNIT_NAME_MAX}
                placeholder="Birim adını yazınız..."
                className="w-full mt-2 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-slate-400" />
              <span>Talep Oluşturan Yetkili *</span>
            </label>
            <input
              type="text"
              value={requesterName}
              onChange={(e) => setRequesterName(e.target.value)}
              maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
              className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>Talep Tarihi</span>
            </label>
            <input
              type="date"
              value={requestDate}
              disabled
              className="w-full px-3 py-2.5 text-xs bg-slate-100 border border-slate-200 rounded-lg text-slate-600 cursor-not-allowed"
            />
          </div>
        </div>
      </div>

      {/* Section 3: Request Details */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">3. İhtiyaç Detayları ve Gerekçe</h3>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700 block">
            Talep Başlığı *
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={VALIDATION_LIMITS.TITLE_MAX}
            placeholder="Örn: Gece Vardiyası Yoğun Bakım Hemşiresi Takviyesi"
            className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5 sm:col-span-1">
            <label className="text-xs font-semibold text-slate-700 block">
              İhtiyaç Duyulan Personel / Hizmet *
            </label>
            <input
              type="text"
              value={neededResource}
              onChange={(e) => setNeededResource(e.target.value)}
              maxLength={VALIDATION_LIMITS.NEEDED_RESOURCE_MAX}
              placeholder="Örn: Sertifikalı Yoğun Bakım Hemşiresi"
              className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              <span>Talep Edilen Kişi Sayısı</span>
            </label>
            <input
              type="number"
              min={0}
              max={VALIDATION_LIMITS.HEADCOUNT_MAX}
              step={1}
              value={headcount}
              onChange={(e) => setHeadcount(e.target.value)}
              className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
            <span className="text-[10px] text-slate-400 block">
              Uygunsa kişi sayısı girin (eğitim/hizmet için 0 bırakabilirsiniz)
            </span>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>İstenen Karşılanma Tarihi *</span>
            </label>
            <input
              type="date"
              value={desiredDate}
              min={requestDate}
              onChange={(e) => setDesiredDate(e.target.value)}
              className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700">
              Gerekçe ve Detaylı Açıklama *
            </label>
            <span className="text-[10px] font-mono text-slate-400">
              {justification.length}/{VALIDATION_LIMITS.JUSTIFICATION_MAX}
            </span>
          </div>
          <textarea
            value={justification}
            onChange={(e) => setJustification(e.target.value)}
            maxLength={VALIDATION_LIMITS.JUSTIFICATION_MAX}
            rows={5}
            placeholder="Mevcut iş yükü, hasta/operasyon etkisi, beklenen yetkinlikler ve ihtiyacın gerekçesini ayrıntılı olarak açıklayın..."
            className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 leading-relaxed"
            required
          />
        </div>
      </div>

      {/* Section 4: File Attachments */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">4. Ek Belgeler (İsteğe Bağlı)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              En fazla {VALIDATION_LIMITS.MAX_ATTACHMENTS} dosya, dosya başına en fazla 500 KB (PDF, PNG, JPG, DOCX, XLSX, TXT, CSV)
            </p>
          </div>
          <span className="text-[11px] font-mono font-semibold text-slate-500">
            {attachments.length}/{VALIDATION_LIMITS.MAX_ATTACHMENTS}
          </span>
        </div>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void handleFilesSelected(e.dataTransfer.files);
          }}
          className="border-2 border-dashed border-slate-200 hover:border-blue-400 rounded-xl p-6 text-center transition-colors bg-slate-50/60"
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ALLOWED_FILE_EXTENSIONS}
            onChange={(e) => void handleFilesSelected(e.target.files)}
            className="hidden"
          />
          <FileUp className="w-7 h-7 text-slate-400 mx-auto mb-2" />
          <p className="text-xs text-slate-600">
            Dosyaları buraya sürükleyin veya{' '}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={attachments.length >= VALIDATION_LIMITS.MAX_ATTACHMENTS}
              className="font-semibold text-blue-600 hover:text-blue-700 underline cursor-pointer disabled:opacity-50"
            >
              bilgisayardan seçin
            </button>
          </p>
        </div>

        {fileError && (
          <p className="text-xs text-rose-600 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>{fileError}</span>
          </p>
        )}

        {attachments.length > 0 && (
          <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {attachments.map((att, idx) => (
              <li key={`${att.fileName}_${idx}`} className="px-3.5 py-2.5 bg-white flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-medium text-slate-800 truncate">{att.fileName}</span>
                  <span className="text-[11px] font-mono text-slate-400 shrink-0">
                    {(att.sizeBytes / 1024).toFixed(1)} KB
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => removeAttachment(idx)}
                  className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                  title="Dosyayı kaldır"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Submit Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 text-white rounded-2xl p-4 sm:px-6">
        <div className="text-xs text-slate-300">
          Talep gönderildiğinde otomatik benzersiz <span className="font-mono text-white">HPM-YYYYAA-XXXXXX</span> takip numarası atanır ve veritabanına kalıcı olarak kaydedilir.
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors shrink-0 cursor-pointer disabled:opacity-60"
        >
          <Send className="w-4 h-4" />
          <span>{submitting ? 'Gönderiliyor...' : 'Talebi Merkezi Yönetime İlet'}</span>
        </button>
      </div>
    </form>
  );
};
