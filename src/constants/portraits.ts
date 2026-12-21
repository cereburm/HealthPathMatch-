/**
 * Persistent client-side portrait registry for HealthPathMatch.
 * Uses ES imports so Vite bundles & hashes each portrait for instant caching in dev & prod.
 * NEVER import this module from server.ts.
 */
import ayseIcuImg from '../assets/images/portrait_ayse_icu_1797819122136.jpg';
import mehmetNurseImg from '../assets/images/portrait_mehmet_nurse_1797819123347.jpg';
import ahmetSupervisorImg from '../assets/images/portrait_ahmet_supervisor_1797819122973.jpg';
import zeynepClinicImg from '../assets/images/portrait_zeynep_clinic_1797819326797.jpg';
import burakErImg from '../assets/images/portrait_burak_er_1797819326272.jpg';
import fatmaCardioImg from '../assets/images/portrait_fatma_cardio_1797819327876.jpg';
import elifSurgeryImg from '../assets/images/portrait_elif_surgery_1797819444011.jpg';
import merveErImg from '../assets/images/portrait_merve_er_1797819447523.jpg';
import denizBiomedImg from '../assets/images/portrait_deniz_biomed_1797819447191.jpg';
import sedaPatientImg from '../assets/images/portrait_seda_patient_1797819579193.jpg';
import canerOrthoImg from '../assets/images/portrait_caner_ortho_1797819580066.jpg';
import muratCardioImg from '../assets/images/portrait_murat_cardio_1797819580787.jpg';
import gamzeRecordsImg from '../assets/images/portrait_gamze_records_1797819641682.jpg';
import keremBiomedImg from '../assets/images/portrait_kerem_biomed_1797819639706.jpg';
import handeEducatorImg from '../assets/images/portrait_hande_educator_1797819643141.jpg';
import onurParamedicImg from '../assets/images/portrait_onur_paramedic_1797819642057.jpg';
import ahmetAnalystImg from '../assets/images/portrait_ahmet_analyst_1797819123846.jpg';
import zeynepAnalystImg from '../assets/images/portrait_zeynep_analyst_1797819123598.jpg';
import mehmetFinanceImg from '../assets/images/portrait_mehmet_finance_1797819328006.jpg';
import elifOpsLeadImg from '../assets/images/portrait_elif_opslead_1797819125632.jpg';
import canHrImg from '../assets/images/portrait_can_hr_1797819328391.jpg';
import burakAgileImg from '../assets/images/portrait_burak_agile_1797819328254.jpg';
import selinMarketingImg from '../assets/images/portrait_selin_marketing_1797819448530.jpg';
import denizFrontendImg from '../assets/images/portrait_deniz_frontend_1797819447980.jpg';
import kaanOpsImg from '../assets/images/portrait_kaan_ops_1797819448312.jpg';
import gozdeCsmImg from '../assets/images/portrait_gozde_csm_1797819581197.jpg';
import onurHrAssistImg from '../assets/images/portrait_onur_hrassist_1797819580426.jpg';
import merveDataEngImg from '../assets/images/portrait_merve_dataeng_1797819581986.jpg';

export const AI_PORTRAIT_MAP: Readonly<Record<string, string>> = {
  // HEALTH module (all 16 distinct healthcare professionals)
  emp_ayse_yilmaz: ayseIcuImg,
  emp_mehmet_kaya: mehmetNurseImg,
  emp_ahmet_yildiz: ahmetSupervisorImg,
  emp_zeynep_demir: zeynepClinicImg,
  emp_burak_sahin: burakErImg,
  emp_fatma_yurt: fatmaCardioImg,
  emp_elif_aydin: elifSurgeryImg,
  emp_merve_koc: merveErImg,
  emp_deniz_arslan: denizBiomedImg,
  emp_seda_celik: sedaPatientImg,
  emp_caner_ozturk: canerOrthoImg,
  emp_murat_erdogan: muratCardioImg,
  emp_gamze_cetin: gamzeRecordsImg,
  emp_kerem_aksoy: keremBiomedImg,
  emp_hande_polat: handeEducatorImg,
  emp_onur_guler: onurParamedicImg,

  // PATHMATCH module (all 12 distinct corporate professionals)
  'emp-1': ahmetAnalystImg,
  'emp-2': zeynepAnalystImg,
  'emp-3': mehmetFinanceImg,
  'emp-4': elifOpsLeadImg,
  'emp-5': canHrImg,
  'emp-6': burakAgileImg,
  'emp-7': selinMarketingImg,
  'emp-8': denizFrontendImg,
  'emp-9': kaanOpsImg,
  'emp-10': gozdeCsmImg,
  'emp-11': onurHrAssistImg,
  'emp-12': merveDataEngImg,
};

const CUSTOM_AVATARS_KEY = 'healthpathmatch_custom_avatars_v1';
export const AVATAR_UPDATED_EVENT = 'hpm-avatar-updated';

function readCustomAvatarsMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(CUSTOM_AVATARS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getCustomAvatar(personId: string): string | null {
  const map = readCustomAvatarsMap();
  const val = map[personId];
  return typeof val === 'string' && val.startsWith('data:image/') ? val : null;
}

export function saveCustomAvatar(personId: string, dataUrl: string): void {
  const map = readCustomAvatarsMap();
  map[personId] = dataUrl;
  localStorage.setItem(CUSTOM_AVATARS_KEY, JSON.stringify(map));
  window.dispatchEvent(new CustomEvent(AVATAR_UPDATED_EVENT, { detail: { personId } }));
}

export function removeCustomAvatar(personId: string): void {
  const map = readCustomAvatarsMap();
  delete map[personId];
  localStorage.setItem(CUSTOM_AVATARS_KEY, JSON.stringify(map));
  window.dispatchEvent(new CustomEvent(AVATAR_UPDATED_EVENT, { detail: { personId } }));
}

export interface ResolvedAvatar {
  src: string | null;
  source: 'custom' | 'ai' | 'initials';
}

export function resolvePersonAvatar(personId: string): ResolvedAvatar {
  const custom = getCustomAvatar(personId);
  if (custom) {
    return { src: custom, source: 'custom' };
  }
  const ai = AI_PORTRAIT_MAP[personId];
  if (ai) {
    return { src: ai, source: 'ai' };
  }
  return { src: null, source: 'initials' };
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase('tr-TR');
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toLocaleUpperCase('tr-TR');
}

const INITIALS_PALETTES = [
  'bg-blue-100 text-blue-800 border-blue-200',
  'bg-emerald-100 text-emerald-800 border-emerald-200',
  'bg-indigo-100 text-indigo-800 border-indigo-200',
  'bg-teal-100 text-teal-800 border-teal-200',
  'bg-slate-200 text-slate-800 border-slate-300',
  'bg-cyan-100 text-cyan-800 border-cyan-200',
  'bg-amber-100 text-amber-800 border-amber-200',
  'bg-violet-100 text-violet-800 border-violet-200',
];

export function getInitialsTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return INITIALS_PALETTES[Math.abs(hash) % INITIALS_PALETTES.length];
}

const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SOURCE_BYTES = 5 * 1024 * 1024; // 5 MB raw input before client compression

/**
 * Validates, center-crops, and compresses a user-uploaded portrait to a 256×256 JPEG data URL.
 */
export async function processUploadedAvatar(file: File): Promise<string> {
  if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
    throw new Error('Lütfen JPG, PNG veya WebP formatında bir fotoğraf seçin.');
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('Fotoğraf boyutu en fazla 5 MB olabilir.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Görsel okunamadı.'));
      el.src = objectUrl;
    });

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Görsel işleme desteklenmiyor.');

    const minDim = Math.min(img.width, img.height);
    const sx = (img.width - minDim) / 2;
    const sy = Math.max(0, (img.height - minDim) / 3); // favor upper framing for portraits
    ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);

    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
