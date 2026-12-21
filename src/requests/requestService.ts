import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  db,
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  ALLOWED_MIME_TYPES,
  AllowedMimeType,
  normalizeRequestStatus,
  PendingAttachmentUpload,
  RequestAttachment,
  RequestHistoryAction,
  RequestHistoryEvent,
  RequestModule,
  RequestPriority,
  RequestStatus,
  STATUS_META,
  STATUS_TO_HISTORY_ACTION,
  UnitRequest,
  UserPrivate,
  UserProfile,
  UserRole,
  VALIDATION_LIMITS,
} from './types';

function makeSafeId(prefix: string): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `${prefix}_${Date.now()}_${suffix}`;
}

export function generateRequestNumber(): string {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < bytes.length; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `HPM-${ym}-${code}`;
}

export function sanitizeFileName(name: string): string {
  const trimmed = name.trim().replace(/[\\/:*?"<>|]/g, '_');
  return trimmed.slice(0, VALIDATION_LIMITS.FILENAME_MAX) || 'dosya';
}

export async function readFileAsPendingAttachment(file: File): Promise<PendingAttachmentUpload> {
  if (!ALLOWED_MIME_TYPES.includes(file.type as AllowedMimeType)) {
    throw new Error(
      `Desteklenmeyen dosya formatı (${file.type || 'bilinmeyen'}). PDF, PNG, JPG, TXT, CSV, DOCX veya XLSX yükleyebilirsiniz.`
    );
  }
  if (file.size <= 0) {
    throw new Error('Boş dosya yüklenemez.');
  }
  if (file.size > VALIDATION_LIMITS.MAX_ATTACHMENT_BYTES) {
    throw new Error('Dosya boyutu en fazla 500 KB olabilir.');
  }

  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Dosya okunamadı.'));
        return;
      }
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Dosya okunurken hata oluştu.'));
    reader.readAsDataURL(file);
  });

  if (base64.length > VALIDATION_LIMITS.MAX_BASE64_LENGTH) {
    throw new Error('Dosya içeriği güvenli boyut sınırını aşıyor.');
  }

  return {
    fileName: sanitizeFileName(file.name),
    mimeType: file.type as AllowedMimeType,
    sizeBytes: Math.round(file.size),
    contentBase64: base64,
  };
}

export function downloadAttachmentSafely(att: RequestAttachment): void {
  if (!ALLOWED_MIME_TYPES.includes(att.mimeType)) {
    throw new Error('Güvenlik nedeniyle bu dosya türü indirilemiyor.');
  }
  const binary = atob(att.contentBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: att.mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = sanitizeFileName(att.fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// -----------------------------------------------------------------------------
// Auth Profile & RBAC Services
// -----------------------------------------------------------------------------
export async function checkIsAdmin(user: User): Promise<boolean> {
  if (!user.emailVerified) return false;
  if (user.email === BOOTSTRAPPED_ADMIN_EMAIL) return true;
  try {
    const adminDoc = await getDoc(doc(db, 'admins', user.uid));
    return adminDoc.exists();
  } catch {
    return false;
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `userProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'userProfiles', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveOwnUserProfile(
  user: User,
  input: { displayName: string; unitName: string; title?: string },
  existing: UserProfile | null,
  isAdminUser: boolean
): Promise<UserProfile> {
  const displayName = input.displayName.trim().slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX);
  const unitName = input.unitName.trim().slice(0, VALIDATION_LIMITS.UNIT_NAME_MAX);
  const title = (input.title || '').trim().slice(0, 120);

  if (displayName.length < VALIDATION_LIMITS.DISPLAY_NAME_MIN) {
    throw new Error('Ad soyad en az 2 karakter olmalıdır.');
  }
  if (unitName.length < VALIDATION_LIMITS.UNIT_NAME_MIN) {
    throw new Error('Birim adı en az 2 karakter olmalıdır.');
  }

  const profileRef = doc(db, 'userProfiles', user.uid);
  const privateRef = doc(db, 'userPrivate', user.uid);

  try {
    if (!existing) {
      const role: UserRole = isAdminUser ? 'admin' : 'unit_user';
      const batch = writeBatch(db);
      const profilePayload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        unitName,
        role,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (title) profilePayload.title = title;

      batch.set(profileRef, profilePayload);
      batch.set(privateRef, {
        uid: user.uid,
        email: user.email || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return {
        uid: user.uid,
        displayName,
        unitName,
        ...(title ? { title } : {}),
        role,
      };
    } else {
      const updatePayload: Record<string, unknown> = {
        displayName,
        unitName,
        updatedAt: serverTimestamp(),
      };
      if (title) updatePayload.title = title;
      await updateDoc(profileRef, updatePayload);
      return {
        ...existing,
        displayName,
        unitName,
        ...(title ? { title } : {}),
      };
    }
  } catch (error) {
    handleFirestoreError(error, existing ? OperationType.UPDATE : OperationType.CREATE, `userProfiles/${user.uid}`);
  }
}

export async function listAllUsersForAdmin(): Promise<
  Array<UserProfile & { email?: string; isAdminRecord: boolean }>
> {
  try {
    const [profilesSnap, privatesSnap, adminsSnap] = await Promise.all([
      getDocs(query(collection(db, 'userProfiles'), limit(100))),
      getDocs(query(collection(db, 'userPrivate'), limit(100))),
      getDocs(query(collection(db, 'admins'), limit(100))),
    ]);

    const emailMap = new Map<string, string>();
    privatesSnap.forEach((d) => {
      const p = d.data() as UserPrivate;
      emailMap.set(p.uid, p.email);
    });

    const adminSet = new Set<string>();
    adminsSnap.forEach((d) => adminSet.add(d.id));

    const results: Array<UserProfile & { email?: string; isAdminRecord: boolean }> = [];
    profilesSnap.forEach((d) => {
      const prof = d.data() as UserProfile;
      const email = emailMap.get(prof.uid);
      results.push({
        ...prof,
        email,
        isAdminRecord: adminSet.has(prof.uid) || email === BOOTSTRAPPED_ADMIN_EMAIL,
      });
    });

    return results.sort((a, b) => a.displayName.localeCompare(b.displayName, 'tr'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'userProfiles');
  }
}

export async function setUserAdminRole(targetUid: string, grantAdmin: boolean): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Oturum açılmamış.');

  try {
    const batch = writeBatch(db);
    const adminRef = doc(db, 'admins', targetUid);
    const profileRef = doc(db, 'userProfiles', targetUid);

    if (grantAdmin) {
      batch.set(adminRef, {
        uid: targetUid,
        grantedByUid: actor.uid,
        createdAt: serverTimestamp(),
      });
      batch.update(profileRef, {
        role: 'admin',
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.delete(adminRef);
      batch.update(profileRef, {
        role: 'unit_user',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${targetUid}`);
  }
}

export async function ensureAdminDocForBootstrapped(user: User): Promise<void> {
  if (!user.emailVerified || user.email !== BOOTSTRAPPED_ADMIN_EMAIL) return;
  try {
    const ref = doc(db, 'admins', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        grantedByUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn('Admin kaydı senkronize edilemedi:', err);
  }
}

export async function revokeAdminRecord(targetUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${targetUid}`);
  }
}

// -----------------------------------------------------------------------------
// Unit Requests CRUD & Atomic Workflow Transitions
// -----------------------------------------------------------------------------
export interface CreateUnitRequestInput {
  unitName: string;
  requesterName: string;
  requestDate: string;
  module: RequestModule;
  category: string;
  title: string;
  neededResource: string;
  headcount: number;
  justification: string;
  priority: RequestPriority;
  desiredDate: string;
  attachments: PendingAttachmentUpload[];
}

function hydrateUnitRequest(raw: Record<string, unknown>): UnitRequest {
  const rawStatus = typeof raw.status === 'string' ? raw.status : 'new';
  return {
    ...(raw as unknown as UnitRequest),
    rawStatus,
    status: normalizeRequestStatus(rawStatus),
    archived: raw.archived === true,
  };
}

export async function createUnitRequest(
  user: User,
  profile: UserProfile,
  input: CreateUnitRequestInput
): Promise<UnitRequest> {
  const requestId = makeSafeId('req');
  const eventId = makeSafeId('evt');
  const requestNumber = generateRequestNumber();

  const unitName = input.unitName.trim().slice(0, VALIDATION_LIMITS.UNIT_NAME_MAX);
  const requesterName = input.requesterName.trim().slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX);
  const title = input.title.trim().slice(0, VALIDATION_LIMITS.TITLE_MAX);
  const neededResource = input.neededResource.trim().slice(0, VALIDATION_LIMITS.NEEDED_RESOURCE_MAX);
  const justification = input.justification.trim().slice(0, VALIDATION_LIMITS.JUSTIFICATION_MAX);
  const headcount = Math.max(
    VALIDATION_LIMITS.HEADCOUNT_MIN,
    Math.min(VALIDATION_LIMITS.HEADCOUNT_MAX, Math.round(Number(input.headcount) || 0))
  );

  if (title.length < VALIDATION_LIMITS.TITLE_MIN) {
    throw new Error('Talep başlığı en az 3 karakter olmalıdır.');
  }
  if (neededResource.length < VALIDATION_LIMITS.NEEDED_RESOURCE_MIN) {
    throw new Error('İhtiyaç duyulan personel veya hizmet alanı en az 2 karakter olmalıdır.');
  }
  if (justification.length < VALIDATION_LIMITS.JUSTIFICATION_MIN) {
    throw new Error('Gerekçe ve detaylı açıklama en az 10 karakter olmalıdır.');
  }
  if (!VALIDATION_LIMITS.DATE_PATTERN.test(input.desiredDate)) {
    throw new Error('Geçerli bir istenen karşılanma tarihi seçin.');
  }
  if (input.attachments.length > VALIDATION_LIMITS.MAX_ATTACHMENTS) {
    throw new Error(`En fazla ${VALIDATION_LIMITS.MAX_ATTACHMENTS} ek dosya yükleyebilirsiniz.`);
  }

  const attachmentNames = input.attachments.map((a) => sanitizeFileName(a.fileName));
  const reqDocData = {
    id: requestId,
    requestNumber,
    unitName,
    requesterName,
    requesterUid: user.uid,
    requestDate: input.requestDate,
    module: input.module,
    category: input.category,
    title,
    neededResource,
    headcount,
    justification,
    priority: input.priority,
    desiredDate: input.desiredDate,
    status: 'new' as RequestStatus,
    adminNote: '',
    archived: false,
    attachmentCount: input.attachments.length,
    attachmentNames,
    lastUpdatedByUid: user.uid,
    lastUpdatedByName: profile.displayName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const historyData = {
    id: eventId,
    requestId,
    actorUid: user.uid,
    actorName: profile.displayName,
    actorRole: 'unit_user' as UserRole,
    action: 'created' as RequestHistoryAction,
    fromStatus: 'none' as const,
    toStatus: 'new' as RequestStatus,
    note: `${unitName} birimi tarafından ${input.module} modülü için yeni talep oluşturuldu.`,
    createdAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'requests', requestId), reqDocData);
    batch.set(doc(db, 'requests', requestId, 'history', eventId), historyData);

    for (const att of input.attachments) {
      const attId = makeSafeId('att');
      batch.set(doc(db, 'requests', requestId, 'attachments', attId), {
        id: attId,
        requestId,
        fileName: sanitizeFileName(att.fileName),
        mimeType: att.mimeType,
        sizeBytes: Math.round(att.sizeBytes),
        contentBase64: att.contentBase64,
        uploadedByUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return {
      ...reqDocData,
      rawStatus: 'new',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `requests/${requestId}`);
  }
}

export async function listMyRequests(uid: string): Promise<UnitRequest[]> {
  try {
    const q = query(
      collection(db, 'requests'),
      where('requesterUid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => hydrateUnitRequest(d.data()));
  } catch (error) {
    try {
      const fallbackQ = query(
        collection(db, 'requests'),
        where('requesterUid', '==', uid),
        limit(100)
      );
      const snap = await getDocs(fallbackQ);
      return snap.docs
        .map((d) => hydrateUnitRequest(d.data()))
        .sort((a, b) => (b.requestDate || '').localeCompare(a.requestDate || ''));
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, 'requests');
    }
    handleFirestoreError(error, OperationType.LIST, 'requests');
  }
}

export async function listAllRequests(): Promise<UnitRequest[]> {
  try {
    const q = query(
      collection(db, 'requests'),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => hydrateUnitRequest(d.data()));
  } catch (error) {
    try {
      const snap = await getDocs(query(collection(db, 'requests'), limit(200)));
      return snap.docs
        .map((d) => hydrateUnitRequest(d.data()))
        .sort((a, b) => (b.requestDate || '').localeCompare(a.requestDate || ''));
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, 'requests');
    }
    handleFirestoreError(error, OperationType.LIST, 'requests');
  }
}

export async function getRequestHistory(requestId: string): Promise<RequestHistoryEvent[]> {
  const path = `requests/${requestId}/history`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as RequestHistoryEvent);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getRequestAttachments(requestId: string): Promise<RequestAttachment[]> {
  const path = `requests/${requestId}/attachments`;
  try {
    const q = query(collection(db, path), limit(VALIDATION_LIMITS.MAX_ATTACHMENTS));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as RequestAttachment);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminTransitionRequestStatus(
  request: UnitRequest,
  adminUser: User,
  adminProfile: UserProfile,
  toStatus: RequestStatus,
  note: string
): Promise<void> {
  const trimmedNote = note.trim().slice(0, VALIDATION_LIMITS.ADMIN_NOTE_MAX);
  if (toStatus === 'awaiting_info' && trimmedNote.length < 5) {
    throw new Error('Bilgi talep etmek için en az 5 karakterlik açıklama girmelisiniz.');
  }

  const action: RequestHistoryAction = STATUS_TO_HISTORY_ACTION[toStatus];
  const fromStatusForLog = (request.rawStatus || request.status) as RequestHistoryEvent['fromStatus'];
  const eventId = makeSafeId('evt');

  const updateFields: Record<string, unknown> = {
    status: toStatus,
    adminNote: trimmedNote || request.adminNote || '',
    updatedAt: serverTimestamp(),
    lastUpdatedByUid: adminUser.uid,
    lastUpdatedByName: adminProfile.displayName,
  };

  // If moving a previously archived request back out of "completed", automatically unarchive it
  if (toStatus !== 'completed' && request.archived) {
    updateFields.archived = false;
    updateFields.archivedAt = null;
    updateFields.archivedByUid = '';
    updateFields.archivedByName = '';
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'requests', request.id), updateFields);

    batch.set(doc(db, 'requests', request.id, 'history', eventId), {
      id: eventId,
      requestId: request.id,
      actorUid: adminUser.uid,
      actorName: adminProfile.displayName,
      actorRole: 'admin' as UserRole,
      action,
      fromStatus: fromStatusForLog,
      toStatus,
      note:
        trimmedNote ||
        `Talep durumu "${STATUS_META[toStatus].label}" olarak güncellendi.`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `requests/${request.id}`);
  }
}

export async function adminAddRequestNote(
  request: UnitRequest,
  adminUser: User,
  adminProfile: UserProfile,
  note: string
): Promise<void> {
  const trimmedNote = note.trim().slice(0, VALIDATION_LIMITS.ADMIN_NOTE_MAX);
  if (trimmedNote.length < 3) {
    throw new Error('Açıklama veya not en az 3 karakter olmalıdır.');
  }

  const eventId = makeSafeId('evt');
  const currentNormalized = normalizeRequestStatus(request.rawStatus || request.status);
  const fromStatusForLog = (request.rawStatus || request.status) as RequestHistoryEvent['fromStatus'];

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'requests', request.id), {
      status: currentNormalized,
      adminNote: trimmedNote,
      updatedAt: serverTimestamp(),
      lastUpdatedByUid: adminUser.uid,
      lastUpdatedByName: adminProfile.displayName,
    });

    batch.set(doc(db, 'requests', request.id, 'history', eventId), {
      id: eventId,
      requestId: request.id,
      actorUid: adminUser.uid,
      actorName: adminProfile.displayName,
      actorRole: 'admin' as UserRole,
      action: 'note_added' as RequestHistoryAction,
      fromStatus: fromStatusForLog,
      toStatus: currentNormalized,
      note: trimmedNote,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `requests/${request.id}`);
  }
}

export async function adminSetRequestArchived(
  request: UnitRequest,
  adminUser: User,
  adminProfile: UserProfile,
  archived: boolean,
  note?: string
): Promise<void> {
  const currentNormalized = normalizeRequestStatus(request.rawStatus || request.status);
  if (archived && currentNormalized !== 'completed') {
    throw new Error('Yalnızca "Tamamlandı" durumundaki talepler arşivlenebilir.');
  }

  const trimmedNote = (note || '').trim().slice(0, VALIDATION_LIMITS.ADMIN_NOTE_MAX);
  const fromStatusForLog = (request.rawStatus || request.status) as RequestHistoryEvent['fromStatus'];
  const eventId = makeSafeId('evt');

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'requests', request.id), {
      status: currentNormalized,
      archived,
      archivedAt: archived ? serverTimestamp() : null,
      archivedByUid: archived ? adminUser.uid : '',
      archivedByName: archived ? adminProfile.displayName : '',
      updatedAt: serverTimestamp(),
      lastUpdatedByUid: adminUser.uid,
      lastUpdatedByName: adminProfile.displayName,
    });

    batch.set(doc(db, 'requests', request.id, 'history', eventId), {
      id: eventId,
      requestId: request.id,
      actorUid: adminUser.uid,
      actorName: adminProfile.displayName,
      actorRole: 'admin' as UserRole,
      action: (archived ? 'archived' : 'unarchived') as RequestHistoryAction,
      fromStatus: fromStatusForLog,
      toStatus: currentNormalized,
      note:
        trimmedNote ||
        (archived
          ? 'Tamamlanan talep arşive kaldırıldı.'
          : 'Talep arşivden çıkarılarak tekrar geçmiş listesine alındı.'),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `requests/${request.id}`);
  }
}

export async function unitSubmitAdditionalInfo(
  request: UnitRequest,
  user: User,
  profile: UserProfile,
  additionalText: string
): Promise<void> {
  const extra = additionalText.trim();
  if (extra.length < 5) {
    throw new Error('Ek bilgi açıklaması en az 5 karakter olmalıdır.');
  }

  const timestampLabel = new Date().toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const mergedJustification = `${request.justification}\n\n[Ek Bilgi - ${timestampLabel}]: ${extra}`.slice(
    0,
    VALIDATION_LIMITS.JUSTIFICATION_MAX
  );

  const fromStatusForLog = (request.rawStatus || request.status) as RequestHistoryEvent['fromStatus'];
  const eventId = makeSafeId('evt');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'requests', request.id), {
      status: 'in_review' as RequestStatus,
      justification: mergedJustification,
      updatedAt: serverTimestamp(),
      lastUpdatedByUid: user.uid,
      lastUpdatedByName: profile.displayName,
    });

    batch.set(doc(db, 'requests', request.id, 'history', eventId), {
      id: eventId,
      requestId: request.id,
      actorUid: user.uid,
      actorName: profile.displayName,
      actorRole: 'unit_user' as UserRole,
      action: 'info_provided' as RequestHistoryAction,
      fromStatus: fromStatusForLog,
      toStatus: 'in_review' as RequestStatus,
      note: extra.slice(0, VALIDATION_LIMITS.HISTORY_NOTE_MAX),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `requests/${request.id}`);
  }
}

export async function addAttachmentToExistingRequest(
  request: UnitRequest,
  user: User,
  profile: UserProfile,
  attachment: PendingAttachmentUpload
): Promise<void> {
  if (request.attachmentCount >= VALIDATION_LIMITS.MAX_ATTACHMENTS) {
    throw new Error(`En fazla ${VALIDATION_LIMITS.MAX_ATTACHMENTS} ek dosya eklenebilir.`);
  }

  const attId = makeSafeId('att');
  const eventId = makeSafeId('evt');
  const safeName = sanitizeFileName(attachment.fileName);
  const nextNames = [...request.attachmentNames, safeName].slice(
    0,
    VALIDATION_LIMITS.MAX_ATTACHMENTS
  );
  const currentNormalized = normalizeRequestStatus(request.rawStatus || request.status);
  const fromStatusForLog = (request.rawStatus || request.status) as RequestHistoryEvent['fromStatus'];

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'requests', request.id), {
      status: currentNormalized,
      attachmentCount: nextNames.length,
      attachmentNames: nextNames,
      updatedAt: serverTimestamp(),
      lastUpdatedByUid: user.uid,
      lastUpdatedByName: profile.displayName,
    });

    batch.set(doc(db, 'requests', request.id, 'attachments', attId), {
      id: attId,
      requestId: request.id,
      fileName: safeName,
      mimeType: attachment.mimeType,
      sizeBytes: Math.round(attachment.sizeBytes),
      contentBase64: attachment.contentBase64,
      uploadedByUid: user.uid,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'requests', request.id, 'history', eventId), {
      id: eventId,
      requestId: request.id,
      actorUid: user.uid,
      actorName: profile.displayName,
      actorRole: (profile.role === 'admin' ? 'admin' : 'unit_user') as UserRole,
      action: 'attachment_added' as RequestHistoryAction,
      fromStatus: fromStatusForLog,
      toStatus: currentNormalized,
      note: `Ek dosya yüklendi: ${safeName}`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `requests/${request.id}/attachments/${attId}`);
  }
}
