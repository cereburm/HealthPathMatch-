import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  BriefcaseBusiness,
  Building2,
  ClipboardList,
  Filter,
  HeartPulse,
  Inbox,
  LogIn,
  LogOut,
  Paperclip,
  PlusCircle,
  RotateCcw,
  Search,
  ShieldCheck,
  UserCog,
  AlertCircle,
  ArrowUpDown,
  Eye,
  CheckCircle2,
  Archive,
  ArchiveRestore,
  BarChart3,
  MessageSquare,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { RequestAuthProvider, useRequestAuth } from './RequestAuthContext';
import {
  DEFAULT_UNITS,
  PRIORITY_META,
  REQUEST_WORKFLOW_STEPS,
  RequestModule,
  RequestStatus,
  STATUS_META,
  UnitRequest,
} from './types';
import { adminSetRequestArchived, listAllRequests, listMyRequests } from './requestService';
import { UnitRequestForm } from './components/UnitRequestForm';
import { RequestDetailModal } from './components/RequestDetailModal';
import { AdminAccessPanel } from './components/AdminAccessPanel';
import { RequestErrorBoundary } from './components/RequestErrorBoundary';

type PortalTab = 'my-requests' | 'new-request' | 'central-admin' | 'access-control';

const PRIORITY_SORT_OPTIONS = [
  { value: 'date_desc', label: 'En Yeni' },
  { value: 'priority_desc', label: 'Öncelik: Yüksekten Düşüğe' },
  { value: 'priority_asc', label: 'Öncelik: Düşükten Yükseğe' },
  { value: 'desired_asc', label: 'İstenen Tarih: En Yakın' },
] as const;

type SortKey = (typeof PRIORITY_SORT_OPTIONS)[number]['value'];

const RequestsPortalInner: React.FC = () => {
  const {
    user,
    profile,
    isAdmin,
    authReady,
    authError,
    signingIn,
    signInWithGoogle,
    signOut,
    saveProfile,
  } = useRequestAuth();

  const [activeTab, setActiveTab] = useState<PortalTab>('my-requests');
  const [myRequests, setMyRequests] = useState<UnitRequest[]>([]);
  const [allRequests, setAllRequests] = useState<UnitRequest[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState<string>('ALL');
  const [moduleFilter, setModuleFilter] = useState<'ALL' | RequestModule>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | RequestStatus>('ALL');
  const [archiveView, setArchiveView] = useState<'active' | 'archived'>('active');
  const [sortBy, setSortBy] = useState<SortKey>('date_desc');

  // Detail modal
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);

  // Profile Setup / Edit state
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profileUnit, setProfileUnit] = useState(DEFAULT_UNITS[0]);
  const [profileCustomUnit, setProfileCustomUnit] = useState('');
  const [profileTitle, setProfileTitle] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Default admin into Central Management tab once loaded
  useEffect(() => {
    if (isAdmin && profile) {
      setActiveTab((prev) => (prev === 'my-requests' ? 'central-admin' : prev));
    }
  }, [isAdmin, profile]);

  useEffect(() => {
    if (profile) {
      setProfileName(profile.displayName);
      if (DEFAULT_UNITS.includes(profile.unitName)) {
        setProfileUnit(profile.unitName);
        setProfileCustomUnit('');
      } else {
        setProfileUnit('__custom__');
        setProfileCustomUnit(profile.unitName);
      }
      setProfileTitle(profile.title || '');
    } else if (user) {
      setProfileName(user.displayName || '');
      setProfileUnit(DEFAULT_UNITS[0]);
      setProfileCustomUnit('');
      setProfileTitle('');
    }
  }, [profile, user]);

  const loadRequests = useCallback(async () => {
    if (!user || !profile) return;
    setLoadingList(true);
    setListError(null);
    try {
      const mine = await listMyRequests(user.uid);
      setMyRequests(mine);
      if (isAdmin) {
        const all = await listAllRequests();
        setAllRequests(all);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Talepler yüklenemedi.';
      setListError(
        msg.includes('Missing or insufficient permissions')
          ? 'Talep listesi görüntüleme yetkiniz doğrulanamadı. Lütfen çıkış yapıp tekrar giriş yapın.'
          : msg
      );
    } finally {
      setLoadingList(false);
    }
  }, [user, profile, isAdmin]);

  useEffect(() => {
    if (authReady && user && profile) {
      void loadRequests();
    }
  }, [authReady, user, profile, loadRequests]);

  const rawSourceList = activeTab === 'central-admin' && isAdmin ? allRequests : myRequests;

  const activeCount = useMemo(
    () => rawSourceList.filter((r) => !r.archived).length,
    [rawSourceList]
  );
  const archivedCount = useMemo(
    () => rawSourceList.filter((r) => r.archived).length,
    [rawSourceList]
  );

  const sourceList = useMemo(
    () => rawSourceList.filter((r) => (archiveView === 'archived' ? Boolean(r.archived) : !r.archived)),
    [rawSourceList, archiveView]
  );

  const availableUnits = useMemo(() => {
    const set = new Set<string>();
    sourceList.forEach((r) => set.add(r.unitName));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
  }, [sourceList]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = sourceList.filter((r) => {
      if (unitFilter !== 'ALL' && r.unitName !== unitFilter) return false;
      if (moduleFilter !== 'ALL' && r.module !== moduleFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (q) {
        const hay = `${r.requestNumber} ${r.title} ${r.unitName} ${r.requesterName} ${r.category} ${r.neededResource}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'priority_desc') {
        return PRIORITY_META[b.priority].rank - PRIORITY_META[a.priority].rank;
      }
      if (sortBy === 'priority_asc') {
        return PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank;
      }
      if (sortBy === 'desired_asc') {
        return a.desiredDate.localeCompare(b.desiredDate);
      }
      return b.requestDate.localeCompare(a.requestDate);
    });
  }, [sourceList, unitFilter, moduleFilter, statusFilter, searchQuery, sortBy]);

  const statusCounts = useMemo(() => {
    const counts: Record<RequestStatus, number> = {
      new: 0,
      in_review: 0,
      in_progress: 0,
      awaiting_info: 0,
      completed: 0,
    };
    sourceList.forEach((r) => {
      counts[r.status] = (counts[r.status] || 0) + 1;
    });
    return counts;
  }, [sourceList]);

  const stageChartData = useMemo(
    () =>
      REQUEST_WORKFLOW_STEPS.map((st) => ({
        status: st,
        name: `${STATUS_META[st].step}. ${STATUS_META[st].shortLabel}`,
        fullLabel: `${STATUS_META[st].step}. ${STATUS_META[st].label}`,
        count: statusCounts[st],
        color: STATUS_META[st].chartColor,
      })),
    [statusCounts]
  );

  const moduleCounts = useMemo(() => {
    let health = 0;
    let pathmatch = 0;
    sourceList.forEach((r) => {
      if (r.module === 'HEALTH') health += 1;
      else if (r.module === 'PATHMATCH') pathmatch += 1;
    });
    return { health, pathmatch };
  }, [sourceList]);

  const handleQuickArchiveToggle = async (req: UnitRequest, nextArchived: boolean) => {
    if (!user || !profile || !isAdmin) return;
    setListError(null);
    try {
      await adminSetRequestArchived(req, user, profile, nextArchived);
      await loadRequests();
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Arşiv durumu güncellenemedi.');
    }
  };

  const selectedRequest = useMemo(() => {
    if (!selectedRequestId) return null;
    return (
      allRequests.find((r) => r.id === selectedRequestId) ||
      myRequests.find((r) => r.id === selectedRequestId) ||
      null
    );
  }, [selectedRequestId, allRequests, myRequests]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    const unitFinal = profileUnit === '__custom__' ? profileCustomUnit.trim() : profileUnit;
    setProfileSaving(true);
    try {
      await saveProfile({
        displayName: profileName,
        unitName: unitFinal,
        title: profileTitle,
      });
      setEditingProfile(false);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Profil kaydedilemedi.');
    } finally {
      setProfileSaving(false);
    }
  };

  // Loading auth state
  if (!authReady) {
    return (
      <div className="min-h-[calc(100vh-3rem)] bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-500">Kimlik doğrulama kontrol ediliyor...</p>
        </div>
      </div>
    );
  }

  // Unauthenticated Corporate Sign-In Screen
  if (!user) {
    return (
      <div className="min-h-[calc(100vh-3rem)] bg-slate-50 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-5 bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
          <div className="md:col-span-3 bg-slate-900 text-white p-7 sm:p-10 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-400/30 text-cyan-300 text-[11px] font-semibold">
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Merkezi Talep Takip & Yönetim Sistemi</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                Birimlerden Merkezi Yönetime Tek Kanaldan Talep Takibi
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                <strong>HEALTH</strong> ve <strong>PATHMATCH</strong> kapsamındaki tüm personel, pozisyon, eğitim ve kariyer gelişim taleplerinizi kalıcı kayıt, benzersiz takip numarası ve 5 aşamalı şeffaf süreç geçmişiyle takip edin.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-800/70 border border-slate-700 space-y-1">
                <div className="font-bold text-white flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Birim Yetkilisi</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Kendi birimi adına talep oluşturur, ek belge yükler ve güncel süreç aşamasını anlık takip eder.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-800/70 border border-slate-700 space-y-1">
                <div className="font-bold text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Merkezi Yönetim</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Tüm birim taleplerini inceler, aşamaları günceller, not ekler ve tamamlanan talepleri arşivler.
                </p>
              </div>
            </div>
          </div>

          <div className="md:col-span-2 p-7 sm:p-10 flex flex-col justify-center space-y-6">
            <div className="space-y-2">
              <h2 className="text-lg font-bold text-slate-900">Güvenli Oturum Aç</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Talep oluşturmak ve birim taleplerini takip etmek için kurumsal Google hesabınızla giriş yapın.
              </p>
            </div>

            {authError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <button
              onClick={() => void signInWithGoogle()}
              disabled={signingIn}
              className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              <span>{signingIn ? 'Bağlanılıyor...' : 'Google ile Giriş Yap'}</span>
            </button>

            <div className="pt-4 border-t border-slate-100 text-[11px] text-slate-400 leading-relaxed">
              Tüm talepler, belgeler, yönetim notları ve durum değişiklikleri kalıcı veritabanında tarih ve kullanıcı bilgisiyle saklanır.
            </div>
          </div>
        </div>
      </div>
    );
  }

  // First-time Unit Profile Setup or Profile Edit Modal
  if (!profile || editingProfile) {
    return (
      <div className="min-h-[calc(100vh-3rem)] bg-slate-50 flex items-center justify-center p-4 sm:p-8">
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-lg p-6 sm:p-8 space-y-5"
        >
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              <UserCog className="w-3.5 h-3.5" />
              <span>{profile ? 'Birim Bilgilerini Güncelle' : 'İlk Giriş · Birim Profili'}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900">
              {profile ? 'Profil Bilgileriniz' : 'Birim ve Yetkili Bilgilerinizi Tamamlayın'}
            </h2>
            <p className="text-xs text-slate-500">
              Oluşturacağınız talepler bu birim adı ve yetkili bilgisiyle kayıt altına alınacaktır.
            </p>
          </div>

          {profileError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {profileError}
            </div>
          )}

          <div className="space-y-3 text-xs">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Ad Soyad *</label>
              <input
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                required
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Görev / Unvan</label>
              <input
                type="text"
                value={profileTitle}
                onChange={(e) => setProfileTitle(e.target.value)}
                placeholder="Örn: Sorumlu Hemşire, Klinik Koordinatörü"
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Bağlı Olduğunuz Birim *</label>
              <select
                value={profileUnit}
                onChange={(e) => setProfileUnit(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              >
                {DEFAULT_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
                <option value="__custom__">Diğer birim (elle gir)</option>
              </select>
              {profileUnit === '__custom__' && (
                <input
                  type="text"
                  value={profileCustomUnit}
                  onChange={(e) => setProfileCustomUnit(e.target.value)}
                  placeholder="Birim adını yazınız..."
                  required
                  className="w-full mt-2 px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                />
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            {profile ? (
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Vazgeç
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signOut()}
                className="px-3 py-2 rounded-lg text-xs font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                Çıkış Yap
              </button>
            )}
            <button
              type="submit"
              disabled={profileSaving}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{profileSaving ? 'Kaydediliyor...' : 'Kaydet ve Devam Et'}</span>
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-3rem)] bg-slate-50 text-slate-800">
      {/* Workspace Header Bar */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-blue-600" />
              <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">
                Birim Talep & Merkezi Yönetim Sistemi
              </h1>
            </div>
            <p className="text-xs text-slate-500">
              HEALTH ve PATHMATCH birim taleplerini oluşturun, 5 aşamalı süreçte takip edin ve merkezi olarak yönetin.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2.5 text-xs">
              <div className="min-w-0">
                <div className="font-bold text-slate-900 leading-tight truncate max-w-[180px]">
                  {profile.displayName}
                </div>
                <div className="text-[10px] text-slate-500 truncate max-w-[180px]">
                  {profile.unitName}
                </div>
              </div>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${
                  isAdmin
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-blue-50 text-blue-700 border-blue-200'
                }`}
              >
                {isAdmin ? 'Merkezi Yönetim' : 'Birim Yetkilisi'}
              </span>
            </div>

            <button
              onClick={() => setEditingProfile(true)}
              title="Birim bilgilerini düzenle"
              className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            >
              <UserCog className="w-4 h-4" />
            </button>

            <button
              onClick={() => void signOut()}
              title="Çıkış yap"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-600 text-xs font-semibold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Çıkış</span>
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-1 overflow-x-auto pb-0 border-t border-slate-100">
          {isAdmin && (
            <button
              onClick={() => setActiveTab('central-admin')}
              className={`px-4 py-3 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'central-admin'
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Merkezi Yönetim Paneli</span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                {allRequests.length}
              </span>
            </button>
          )}

          <button
            onClick={() => setActiveTab('my-requests')}
            className={`px-4 py-3 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'my-requests'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Inbox className="w-3.5 h-3.5" />
            <span>Taleplerim</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">
              {myRequests.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('new-request')}
            className={`px-4 py-3 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'new-request'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Yeni Talep Oluştur</span>
          </button>

          {isAdmin && (
            <button
              onClick={() => setActiveTab('access-control')}
              className={`px-4 py-3 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'access-control'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <UserCog className="w-3.5 h-3.5" />
              <span>Yetki Yönetimi</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {activeTab === 'new-request' && (
          <UnitRequestForm
            user={user}
            profile={profile}
            onCreated={async (created) => {
              await loadRequests();
              setSelectedRequestId(created.id);
              setActiveTab(isAdmin ? 'central-admin' : 'my-requests');
            }}
          />
        )}

        {activeTab === 'access-control' && isAdmin && (
          <AdminAccessPanel currentUid={user.uid} />
        )}

        {(activeTab === 'my-requests' || (activeTab === 'central-admin' && isAdmin)) && (
          <div className="space-y-5">
            {/* Active / Archive Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 rounded-xl bg-slate-200/70 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setArchiveView('active');
                    setStatusFilter('ALL');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    archiveView === 'active'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Inbox className="w-3.5 h-3.5" />
                  <span>Aktif Süreç</span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                    {activeCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setArchiveView('archived');
                    setStatusFilter('ALL');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    archiveView === 'archived'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Arşiv</span>
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                      archiveView === 'archived'
                        ? 'bg-slate-700 text-slate-100'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {archivedCount}
                  </span>
                </button>
              </div>
              <span className="text-[11px] text-slate-500">
                {archiveView === 'archived'
                  ? 'Tamamlanıp arşivlenmiş talepler geçmişten görüntüleniyor.'
                  : '1. Yeni Talep → 2. İnceleniyor → 3. İşleme Alındı → 4. Bilgi Bekleniyor → 5. Tamamlandı'}
              </span>
            </div>

            {/* 5-Stage Status KPI Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {REQUEST_WORKFLOW_STEPS.map((st) => {
                const meta = STATUS_META[st];
                const active = statusFilter === st;
                return (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(active ? 'ALL' : st)}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      active
                        ? `${meta.bg} ${meta.border} ring-2 ring-slate-900/15`
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
                        <span className="text-[10px] font-bold text-slate-400">
                          {meta.step}. AŞAMA
                        </span>
                      </span>
                      <span className="font-mono text-xl font-black text-slate-900">
                        {statusCounts[st]}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-700 mt-1.5 truncate">
                      {meta.label}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 5-Stage Tracking Chart & Module Summary */}
            {sourceList.length > 0 && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                      <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
                      <span>
                        Talep Süreç Dağılımı ({archiveView === 'archived' ? 'Arşiv' : 'Aktif Süreç'})
                      </span>
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500">
                      Toplam: {sourceList.length}
                    </span>
                  </div>
                  <div className="h-[190px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stageChartData} margin={{ top: 8, right: 8, left: -20, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 10, fill: '#475569' }}
                          interval={0}
                        />
                        <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                        <Tooltip
                          cursor={{ fill: '#f1f5f9' }}
                          contentStyle={{
                            borderRadius: '10px',
                            borderColor: '#cbd5e1',
                            fontSize: '12px',
                          }}
                          labelFormatter={(_label, payload) => {
                            const first = payload?.[0]?.payload as { fullLabel?: string } | undefined;
                            return first?.fullLabel || '';
                          }}
                          formatter={(value) => [`${value} talep`, 'Kayıt Sayısı']}
                        />
                        <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={44}>
                          {stageChartData.map((entry) => (
                            <Cell key={entry.status} fill={entry.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
                      Modül & Arşiv Özeti
                    </h3>
                    <div className="space-y-2.5 text-xs">
                      <div className="flex items-center justify-between p-2.5 rounded-xl bg-blue-50/70 border border-blue-100">
                        <span className="font-bold text-blue-800 inline-flex items-center gap-1.5">
                          <HeartPulse className="w-3.5 h-3.5" />
                          <span>HEALTH</span>
                        </span>
                        <span className="font-mono font-black text-blue-900">
                          {moduleCounts.health}
                        </span>
                      </div>
                      <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
                        <span className="font-bold text-emerald-800 inline-flex items-center gap-1.5">
                          <BriefcaseBusiness className="w-3.5 h-3.5" />
                          <span>PATHMATCH</span>
                        </span>
                        <span className="font-mono font-black text-emerald-900">
                          {moduleCounts.pathmatch}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
                    <span>Arşivlenen (Tamamlanan)</span>
                    <span className="font-mono font-bold text-slate-900">{archivedCount} kayıt</span>
                  </div>
                </div>
              </div>
            )}

            {/* Filter & Sort Toolbar */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Talep no (HPM-...), başlık, birim veya yetkili ara..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-slate-400" />
                  <select
                    value={moduleFilter}
                    onChange={(e) => setModuleFilter(e.target.value as 'ALL' | RequestModule)}
                    className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
                  >
                    <option value="ALL">Tüm Modüller</option>
                    <option value="HEALTH">HEALTH</option>
                    <option value="PATHMATCH">PATHMATCH</option>
                  </select>
                </div>

                {activeTab === 'central-admin' && (
                  <select
                    value={unitFilter}
                    onChange={(e) => setUnitFilter(e.target.value)}
                    className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
                  >
                    <option value="ALL">Tüm Birimler</option>
                    {availableUnits.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'ALL' | RequestStatus)}
                  className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
                >
                  <option value="ALL">Tüm Durumlar</option>
                  {REQUEST_WORKFLOW_STEPS.map((st) => (
                    <option key={st} value={st}>
                      {STATUS_META[st].step}. {STATUS_META[st].label}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1.5">
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortKey)}
                    className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium"
                  >
                    {PRIORITY_SORT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  onClick={() => void loadRequests()}
                  title="Listeyi yenile"
                  className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {listError && (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{listError}</span>
              </div>
            )}

            {/* Requests Table */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              {loadingList ? (
                <div className="p-12 text-center space-y-2">
                  <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-slate-400">Talepler yükleniyor...</p>
                </div>
              ) : filteredRequests.length === 0 ? (
                <div className="p-12 text-center space-y-3">
                  <Inbox className="w-9 h-9 text-slate-300 mx-auto" />
                  <div className="text-sm font-bold text-slate-700">
                    {sourceList.length === 0
                      ? 'Henüz kayıtlı talep bulunmuyor.'
                      : 'Seçilen filtrelere uygun talep bulunamadı.'}
                  </div>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    {sourceList.length === 0
                      ? 'Yeni bir birim talebi oluşturduğunuzda benzersiz talep numarasıyla kalıcı olarak veritabanına kaydedilir ve burada listelenir.'
                      : 'Arama kriterlerinizi veya durum/modül filtrelerini temizleyip tekrar deneyin.'}
                  </p>
                  {sourceList.length === 0 && (
                    <button
                      onClick={() => setActiveTab('new-request')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>İlk Talebi Oluştur</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Talep No</th>
                        <th className="px-4 py-3">Modül</th>
                        <th className="px-4 py-3">Başlık & Kategori</th>
                        <th className="px-4 py-3">Birim / Yetkili</th>
                        <th className="px-4 py-3">Öncelik</th>
                        <th className="px-4 py-3">İstenen Tarih</th>
                        <th className="px-4 py-3">Durum</th>
                        <th className="px-4 py-3 text-right">Detay</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredRequests.map((req) => {
                        const pMeta = PRIORITY_META[req.priority];
                        const sMeta = STATUS_META[req.status];
                        return (
                          <tr
                            key={req.id}
                            onClick={() => setSelectedRequestId(req.id)}
                            className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                          >
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                {req.requestNumber}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded ${
                                  req.module === 'HEALTH'
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-emerald-600 text-white'
                                }`}
                              >
                                {req.module === 'HEALTH' ? (
                                  <HeartPulse className="w-3 h-3" />
                                ) : (
                                  <BriefcaseBusiness className="w-3 h-3" />
                                )}
                                {req.module}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 min-w-[220px]">
                              <div className="font-bold text-slate-900 line-clamp-1">{req.title}</div>
                              <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                                <span>{req.category}</span>
                                {req.headcount > 0 && (
                                  <span className="font-mono text-slate-600">· {req.headcount} kişi</span>
                                )}
                                {req.attachmentCount > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-slate-500">
                                    <Paperclip className="w-3 h-3" />
                                    {req.attachmentCount}
                                  </span>
                                )}
                                {req.adminNote && (
                                  <span
                                    title={`Yönetim notu: ${req.adminNote}`}
                                    className="inline-flex items-center gap-0.5 text-indigo-600"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                    Not
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <div className="font-semibold text-slate-800">{req.unitName}</div>
                              <div className="text-[11px] text-slate-500">{req.requesterName}</div>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${pMeta.bg} ${pMeta.text} ${pMeta.border}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${pMeta.dot}`} />
                                {pMeta.label}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap font-mono text-slate-700">
                              {req.desiredDate}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${sMeta.bg} ${sMeta.text} ${sMeta.border}`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${sMeta.dot}`} />
                                  {sMeta.label}
                                </span>
                                {req.archived && (
                                  <span
                                    title="Arşivlendi"
                                    className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200"
                                  >
                                    <Archive className="w-2.5 h-2.5" />
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {isAdmin && req.status === 'completed' && !req.archived && (
                                  <button
                                    type="button"
                                    title="Tamamlanan talebi arşive kaldır"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleQuickArchiveToggle(req, true);
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-900 hover:text-white text-slate-600 text-[11px] font-semibold transition-colors cursor-pointer"
                                  >
                                    <Archive className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {isAdmin && req.archived && (
                                  <button
                                    type="button"
                                    title="Arşivden çıkar"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleQuickArchiveToggle(req, false);
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-500 hover:text-white text-amber-700 text-[11px] font-semibold transition-colors cursor-pointer"
                                  >
                                    <ArchiveRestore className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedRequestId(req.id);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 text-[11px] font-semibold transition-colors cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>İncele</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Request Detail Modal */}
      {selectedRequest && (
        <RequestDetailModal
          request={selectedRequest}
          user={user}
          profile={profile}
          isAdmin={isAdmin}
          onClose={() => setSelectedRequestId(null)}
          onUpdated={loadRequests}
        />
      )}
    </div>
  );
};

export default function RequestsPortal() {
  return (
    <RequestErrorBoundary>
      <RequestAuthProvider>
        <RequestsPortalInner />
      </RequestAuthProvider>
    </RequestErrorBoundary>
  );
}
