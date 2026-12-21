import React, { useEffect, useState } from 'react';
import { ShieldCheck, Users, RotateCcw, AlertCircle, Building2 } from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../../firebase';
import { UserProfile } from '../types';
import { listAllUsersForAdmin, setUserAdminRole } from '../requestService';

interface AdminAccessPanelProps {
  currentUid: string;
}

export const AdminAccessPanel: React.FC<AdminAccessPanelProps> = ({ currentUid }) => {
  const [users, setUsers] = useState<Array<UserProfile & { email?: string; isAdminRecord: boolean }>>([]);
  const [loading, setLoading] = useState(true);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listAllUsersForAdmin();
      setUsers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kullanıcı listesi alınamadı.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleToggleAdmin = async (
    target: UserProfile & { email?: string; isAdminRecord: boolean }
  ) => {
    if (target.email === BOOTSTRAPPED_ADMIN_EMAIL || target.uid === currentUid) return;
    setBusyUid(target.uid);
    setError(null);
    try {
      await setUserAdminRole(target.uid, !target.isAdminRecord);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rol güncellenemedi.');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <span>Merkezi Yönetim Yetki Kontrolü</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Merkezi talep takibi, durum güncelleme ve arşivleme yetkisine sahip yöneticileri görüntüleyin ve yönetin.
          </p>
        </div>
        <button
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Yenile</span>
        </button>
      </div>

      {error && (
        <div className="m-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="p-10 text-center text-xs text-slate-400">Kullanıcılar yükleniyor...</div>
      ) : users.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
          <Users className="w-6 h-6 text-slate-300" />
          <span>Henüz kayıtlı birim kullanıcısı bulunmuyor.</span>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-5 py-3">Kullanıcı</th>
                <th className="px-5 py-3">Birim</th>
                <th className="px-5 py-3">E-posta</th>
                <th className="px-5 py-3">Yetki Rolü</th>
                <th className="px-5 py-3 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const isRoot = u.email === BOOTSTRAPPED_ADMIN_EMAIL;
                const isSelf = u.uid === currentUid;
                return (
                  <tr key={u.uid} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-semibold text-slate-900">
                      {u.displayName}
                      {u.title && (
                        <span className="block text-[10px] font-normal text-slate-500">
                          {u.title}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-slate-700">
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="w-3 h-3 text-slate-400" />
                        {u.unitName}
                      </span>
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] text-slate-500">
                      {u.email || '—'}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${
                          u.isAdminRecord
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}
                      >
                        {u.isAdminRecord ? 'Merkezi Yönetici' : 'Birim Yetkilisi'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      {isRoot || isSelf ? (
                        <span className="text-[11px] text-slate-400 italic">
                          {isRoot ? 'Ana Yönetici' : 'Mevcut Oturum'}
                        </span>
                      ) : (
                        <button
                          disabled={busyUid === u.uid}
                          onClick={() => void handleToggleAdmin(u)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                            u.isAdminRecord
                              ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {busyUid === u.uid
                            ? 'Güncelleniyor...'
                            : u.isAdminRecord
                            ? 'Yöneticiliği Kaldır'
                            : 'Yönetici Yap'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
