import React, { useEffect, useRef, useState } from 'react';
import { Camera, Sparkles, Trash2 } from 'lucide-react';
import {
  AVATAR_UPDATED_EVENT,
  getInitials,
  getInitialsTone,
  processUploadedAvatar,
  removeCustomAvatar,
  resolvePersonAvatar,
  ResolvedAvatar,
} from '../../constants/portraits';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface ProfileAvatarProps {
  personId: string;
  name: string;
  size?: AvatarSize;
  showAiBadge?: boolean;
  allowUpload?: boolean;
  darkSurface?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<AvatarSize, { box: string; text: string; badge: string }> = {
  xs: { box: 'w-7 h-7', text: 'text-[10px]', badge: 'text-[8px]' },
  sm: { box: 'w-9 h-9', text: 'text-xs', badge: 'text-[9px]' },
  md: { box: 'w-11 h-11', text: 'text-sm', badge: 'text-[9px]' },
  lg: { box: 'w-16 h-16', text: 'text-lg', badge: 'text-[10px]' },
  xl: { box: 'w-20 h-20', text: 'text-xl', badge: 'text-[10px]' },
};

export const ProfileAvatar: React.FC<ProfileAvatarProps> = ({
  personId,
  name,
  size = 'sm',
  showAiBadge = false,
  allowUpload = false,
  darkSurface = false,
  className = '',
}) => {
  const [avatar, setAvatar] = useState<ResolvedAvatar>(() => resolvePersonAvatar(personId));
  const [imgFailed, setImgFailed] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setAvatar(resolvePersonAvatar(personId));
    setImgFailed(false);
    setUploadError(null);
  }, [personId]);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ personId?: string }>).detail;
      if (!detail || detail.personId === personId) {
        setAvatar(resolvePersonAvatar(personId));
        setImgFailed(false);
      }
    };
    window.addEventListener(AVATAR_UPDATED_EVENT, handler);
    return () => window.removeEventListener(AVATAR_UPDATED_EVENT, handler);
  }, [personId]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const dataUrl = await processUploadedAvatar(file);
      const { saveCustomAvatar } = await import('../../constants/portraits');
      saveCustomAvatar(personId, dataUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Fotoğraf yüklenemedi.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleResetPhoto = () => {
    removeCustomAvatar(personId);
    setUploadError(null);
  };

  const sizeCfg = SIZE_CLASSES[size];
  const initials = getInitials(name);
  const tone = getInitialsTone(personId || name);
  const showImage = Boolean(avatar.src && !imgFailed);

  const circleNode = (
    <div
      className={`relative rounded-full overflow-hidden shrink-0 border border-slate-200/80 shadow-xs flex items-center justify-center ${sizeCfg.box} ${
        showImage ? 'bg-slate-100' : tone
      } ${className}`}
      title={
        avatar.source === 'ai' && showImage
          ? `${name} (AI tarafından oluşturulan temsili portre)`
          : name
      }
    >
      {showImage ? (
        <img
          src={avatar.src!}
          alt={
            avatar.source === 'ai'
              ? `${name} - AI ile oluşturulmuş temsili portre`
              : `${name} profil fotoğrafı`
          }
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <span className={`font-bold tracking-tight select-none ${sizeCfg.text}`}>
          {initials}
        </span>
      )}
    </div>
  );

  if (!allowUpload && !showAiBadge) {
    return circleNode;
  }

  return (
    <div className="flex flex-col items-center gap-1.5 shrink-0">
      <div className="relative group">
        {circleNode}
        {allowUpload && (
          <>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              title="Gerçek profil fotoğrafı yükle"
              className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-slate-900 hover:bg-blue-600 text-white border-2 border-white flex items-center justify-center shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              <Camera className="w-3 h-3" />
            </button>
          </>
        )}
      </div>

      {showAiBadge && showImage && avatar.source === 'ai' && (
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-medium text-[9px] whitespace-nowrap ${
            darkSurface
              ? 'bg-white/10 border-white/20 text-slate-200'
              : 'bg-slate-100 border-slate-200 text-slate-500'
          }`}
          title="Bu görsel yapay zeka tarafından oluşturulmuş temsili bir portredir."
        >
          <Sparkles className={`w-2.5 h-2.5 ${darkSurface ? 'text-emerald-300' : 'text-slate-400'}`} />
          <span>AI Portre</span>
        </span>
      )}

      {allowUpload && (
        <div className="flex items-center gap-2 text-[10px]">
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className={`font-semibold cursor-pointer ${
              darkSurface
                ? 'text-emerald-300 hover:text-emerald-200'
                : 'text-blue-600 hover:text-blue-700'
            }`}
          >
            {uploading ? 'Yükleniyor...' : avatar.source === 'custom' ? 'Değiştir' : 'Fotoğraf Yükle'}
          </button>
          {avatar.source === 'custom' && (
            <button
              type="button"
              onClick={handleResetPhoto}
              title="Yüklenen fotoğrafı kaldır"
              className={`cursor-pointer ${
                darkSurface
                  ? 'text-slate-300 hover:text-rose-300'
                  : 'text-slate-400 hover:text-rose-600'
              }`}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {uploadError && (
        <span className="text-[10px] text-rose-600 max-w-[140px] text-center leading-tight">
          {uploadError}
        </span>
      )}
    </div>
  );
};
