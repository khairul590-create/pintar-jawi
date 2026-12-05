import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, db, googleProvider } from '../firebase';
import { AnnouncementRecord, QuizAttemptRecord, StudentProfile } from '../types';
import { handleFirestoreError, OperationType } from '../utils/firestoreErrors';

const LOCAL_PROFILES_KEY = 'pintar_jawi_local_profiles_v1';
const LOCAL_ACTIVE_ID_KEY = 'pintar_jawi_active_profile_id_v1';
const LOCAL_ATTEMPTS_KEY = 'pintar_jawi_local_attempts_v1';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `murid_${Date.now()}`;
}

function clampString(value: string, min: number, max: number, fallback: string): string {
  const trimmed = value.trim().slice(0, max);
  if (trimmed.length < min) return fallback;
  return trimmed;
}

function clampNumber(val: unknown, min: number, max: number, fallback = 0): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.min(max, Math.max(min, num));
}

function toStringArray(val: unknown, maxCount: number, maxLen: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim().slice(0, maxLen))
    .slice(0, maxCount);
}

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  return Date.now();
}

function hydrateLocalProfile(raw: Partial<StudentProfile>): StudentProfile {
  return {
    uid: String(raw.uid || `local_${Date.now()}`),
    nama: String(raw.nama || 'Murid Jawi'),
    kelas: String(raw.kelas || '4 Ibnu Sina'),
    email: raw.email,
    authMode: raw.authMode === 'google' ? 'google' : 'profil_kelas',
    tier1Best: clampNumber(raw.tier1Best, 0, 100),
    tier2Best: clampNumber(raw.tier2Best, 0, 100),
    tier3Best: clampNumber(raw.tier3Best, 0, 100),
    totalStars: clampNumber(raw.totalStars, 0, 10000),
    masteredCount: clampNumber(raw.masteredCount, 0, 100),
    masteredCardIds: toStringArray(raw.masteredCardIds, 100, 64),
    exploredLettersCount: clampNumber(raw.exploredLettersCount, 0, 37),
    syllablesBuiltCount: clampNumber(raw.syllablesBuiltCount, 0, 1000),
    spellingCompletedIds: toStringArray(raw.spellingCompletedIds, 30, 64),
    spellingCompletedCount: clampNumber(raw.spellingCompletedCount, 0, 30),
    weakTopics: toStringArray(raw.weakTopics, 15, 60),
    lastModule: String(raw.lastModule || 'Huruf Jawi').slice(0, 40),
    teacherNote: typeof raw.teacherNote === 'string' ? raw.teacherNote.slice(0, 280) : undefined,
    assignedFocus: typeof raw.assignedFocus === 'string' ? raw.assignedFocus.slice(0, 80) : undefined,
    createdAtMs: typeof raw.createdAtMs === 'number' ? raw.createdAtMs : Date.now(),
    updatedAtMs: typeof raw.updatedAtMs === 'number' ? raw.updatedAtMs : Date.now(),
    isCloudSynced: Boolean(raw.isCloudSynced),
  };
}

function hydrateCloudProfile(uid: string, data: Record<string, unknown>, email?: string): StudentProfile {
  return {
    uid,
    nama: String(data.nama || 'Murid Jawi'),
    kelas: String(data.kelas || '4 Ibnu Sina'),
    email,
    authMode: data.authMode === 'profil_kelas' ? 'profil_kelas' : 'google',
    tier1Best: clampNumber(data.tier1Best, 0, 100),
    tier2Best: clampNumber(data.tier2Best, 0, 100),
    tier3Best: clampNumber(data.tier3Best, 0, 100),
    totalStars: clampNumber(data.totalStars, 0, 10000),
    masteredCount: clampNumber(data.masteredCount, 0, 100),
    masteredCardIds: toStringArray(data.masteredCardIds, 100, 64),
    exploredLettersCount: clampNumber(data.exploredLettersCount, 0, 37),
    syllablesBuiltCount: clampNumber(data.syllablesBuiltCount, 0, 1000),
    spellingCompletedIds: toStringArray(data.spellingCompletedIds, 30, 64),
    spellingCompletedCount: clampNumber(data.spellingCompletedCount, 0, 30),
    weakTopics: toStringArray(data.weakTopics, 15, 60),
    lastModule: String(data.lastModule || 'Huruf Jawi').slice(0, 40),
    teacherNote: typeof data.teacherNote === 'string' ? data.teacherNote.slice(0, 280) : undefined,
    assignedFocus: typeof data.assignedFocus === 'string' ? data.assignedFocus.slice(0, 80) : undefined,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
    isCloudSynced: true,
  };
}

export function getLocalProfiles(): StudentProfile[] {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(hydrateLocalProfile) : [];
  } catch {
    return [];
  }
}

export function saveLocalProfiles(profiles: StudentProfile[]): void {
  try {
    localStorage.setItem(LOCAL_PROFILES_KEY, JSON.stringify(profiles.slice(0, 60)));
  } catch {
    // Ignore storage quota issues
  }
}

export function getActiveLocalProfileId(): string | null {
  try {
    return localStorage.getItem(LOCAL_ACTIVE_ID_KEY);
  } catch {
    return null;
  }
}

export function setActiveLocalProfileId(uid: string | null): void {
  try {
    if (uid) {
      localStorage.setItem(LOCAL_ACTIVE_ID_KEY, uid);
    } else {
      localStorage.removeItem(LOCAL_ACTIVE_ID_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getLocalAttempts(): QuizAttemptRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_ATTEMPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalAttempt(attempt: QuizAttemptRecord): void {
  const current = getLocalAttempts();
  const next = [attempt, ...current].slice(0, 150);
  try {
    localStorage.setItem(LOCAL_ATTEMPTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function createOrUpdateLocalProfile(nama: string, kelas: string, existingUid?: string): StudentProfile {
  const profiles = getLocalProfiles();
  const cleanNama = clampString(nama, 2, 80, 'Murid Jawi');
  const cleanKelas = clampString(kelas, 2, 40, '4 Ibnu Sina');
  const now = Date.now();

  if (existingUid) {
    const idx = profiles.findIndex((p) => p.uid === existingUid);
    if (idx !== -1) {
      const updated: StudentProfile = {
        ...profiles[idx],
        nama: cleanNama,
        kelas: cleanKelas,
        updatedAtMs: now,
      };
      profiles[idx] = updated;
      saveLocalProfiles(profiles);
      setActiveLocalProfileId(updated.uid);
      return updated;
    }
  }

  const newUid = sanitizeId(`local_${cleanNama.toLowerCase().replace(/\s+/g, '_')}_${now}`);
  const created = hydrateLocalProfile({
    uid: newUid,
    nama: cleanNama,
    kelas: cleanKelas,
    authMode: 'profil_kelas',
    createdAtMs: now,
    updatedAtMs: now,
    isCloudSynced: false,
  });
  saveLocalProfiles([created, ...profiles]);
  setActiveLocalProfileId(created.uid);
  return created;
}

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

export async function checkIsAdminUser(user: User | null): Promise<boolean> {
  if (!user) return false;
  if (user.email?.toLowerCase() === 'khairul590@gmail.com') return true;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', sanitizeId(user.uid)));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export async function fetchOrCreateCloudProfile(
  user: User,
  overrides?: { nama?: string; kelas?: string },
): Promise<{ profile: StudentProfile; isNew: boolean }> {
  const uid = sanitizeId(user.uid);
  const studentPath = `students/${uid}`;
  const docRef = doc(db, 'students', uid);

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      if (overrides?.nama || overrides?.kelas) {
        const nextNama = clampString(overrides.nama || String(data.nama || ''), 2, 80, 'Murid Jawi');
        const nextKelas = clampString(overrides.kelas || String(data.kelas || ''), 2, 40, '4 Ibnu Sina');
        await updateDoc(docRef, {
          nama: nextNama,
          kelas: nextKelas,
          updatedAt: serverTimestamp(),
        });
        const profile = hydrateCloudProfile(uid, { ...data, nama: nextNama, kelas: nextKelas }, user.email || undefined);
        profile.updatedAtMs = Date.now();
        return { isNew: false, profile };
      }

      // Touch updatedAt quietly on sign-in so teacher sees who signed in recently
      await updateDoc(docRef, {
        updatedAt: serverTimestamp(),
      });
      const profile = hydrateCloudProfile(uid, data, user.email || undefined);
      profile.updatedAtMs = Date.now();
      return { isNew: false, profile };
    }

    const defaultNama = clampString(overrides?.nama || user.displayName || 'Murid Jawi', 2, 80, 'Murid Jawi');
    const defaultKelas = clampString(overrides?.kelas || '4 Ibnu Sina', 2, 40, '4 Ibnu Sina');

    await setDoc(docRef, {
      uid,
      nama: defaultNama,
      kelas: defaultKelas,
      authMode: 'google',
      tier1Best: 0,
      tier2Best: 0,
      tier3Best: 0,
      totalStars: 0,
      masteredCount: 0,
      masteredCardIds: [],
      exploredLettersCount: 0,
      syllablesBuiltCount: 0,
      spellingCompletedIds: [],
      spellingCompletedCount: 0,
      weakTopics: [],
      lastModule: 'Huruf Jawi',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (user.email) {
      const piiRef = doc(db, 'students', uid, 'private', 'info');
      await setDoc(piiRef, {
        uid,
        email: user.email.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    }

    return {
      isNew: true,
      profile: hydrateLocalProfile({
        uid,
        nama: defaultNama,
        kelas: defaultKelas,
        email: user.email || undefined,
        authMode: 'google',
        isCloudSynced: true,
      }),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, studentPath);
  }
}

export async function updateStudentFlashcards(
  profile: StudentProfile,
  masteredCardIds: string[],
): Promise<StudentProfile> {
  const sanitizedIds = toStringArray(masteredCardIds, 100, 64);

  const updated: StudentProfile = {
    ...profile,
    masteredCardIds: sanitizedIds,
    masteredCount: sanitizedIds.length,
    lastModule: 'Kad Imbas',
    updatedAtMs: Date.now(),
  };

  if (profile.isCloudSynced && auth.currentUser?.uid === profile.uid) {
    const path = `students/${profile.uid}`;
    try {
      await updateDoc(doc(db, 'students', profile.uid), {
        masteredCardIds: sanitizedIds,
        masteredCount: sanitizedIds.length,
        lastModule: 'Kad Imbas',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const profiles = getLocalProfiles();
    const idx = profiles.findIndex((p) => p.uid === profile.uid);
    if (idx !== -1) {
      profiles[idx] = updated;
      saveLocalProfiles(profiles);
    }
  }

  return updated;
}

export async function updateStudentModuleProgress(
  profile: StudentProfile,
  patch: {
    exploredLettersCount?: number;
    syllablesBuiltCount?: number;
    spellingCompletedIds?: string[];
    lastModule?: string;
  },
): Promise<StudentProfile> {
  const nextExplored =
    patch.exploredLettersCount !== undefined
      ? clampNumber(Math.max(profile.exploredLettersCount, patch.exploredLettersCount), 0, 37)
      : profile.exploredLettersCount;
  const nextSyllables =
    patch.syllablesBuiltCount !== undefined
      ? clampNumber(Math.max(profile.syllablesBuiltCount, patch.syllablesBuiltCount), 0, 1000)
      : profile.syllablesBuiltCount;
  const nextSpellingIds =
    patch.spellingCompletedIds !== undefined
      ? toStringArray(
          Array.from(new Set([...profile.spellingCompletedIds, ...patch.spellingCompletedIds])),
          30,
          64,
        )
      : profile.spellingCompletedIds;
  const nextLastModule = clampString(patch.lastModule || profile.lastModule || 'Huruf Jawi', 2, 40, 'Huruf Jawi');

  const updated: StudentProfile = {
    ...profile,
    exploredLettersCount: nextExplored,
    syllablesBuiltCount: nextSyllables,
    spellingCompletedIds: nextSpellingIds,
    spellingCompletedCount: nextSpellingIds.length,
    lastModule: nextLastModule,
    updatedAtMs: Date.now(),
  };

  if (profile.isCloudSynced && auth.currentUser?.uid === profile.uid) {
    const path = `students/${profile.uid}`;
    try {
      await updateDoc(doc(db, 'students', profile.uid), {
        exploredLettersCount: nextExplored,
        syllablesBuiltCount: nextSyllables,
        spellingCompletedIds: nextSpellingIds,
        spellingCompletedCount: nextSpellingIds.length,
        lastModule: nextLastModule,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const profiles = getLocalProfiles();
    const idx = profiles.findIndex((p) => p.uid === profile.uid);
    if (idx !== -1) {
      profiles[idx] = updated;
      saveLocalProfiles(profiles);
    }
  }

  return updated;
}

export async function recordQuizAttempt(
  profile: StudentProfile,
  params: {
    tier: 1 | 2 | 3;
    tierTitle: string;
    score: number;
    correctCount: number;
    totalQuestions: number;
    starsEarned: number;
    wrongTopics: string[];
    wrongQuestionIds: string[];
    correctTopics: string[];
  },
): Promise<{ updatedProfile: StudentProfile; attempt: QuizAttemptRecord }> {
  const score = clampNumber(params.score, 0, 100);
  const totalQuestions = clampNumber(params.totalQuestions, 1, 50, 8);
  const correctCount = clampNumber(params.correctCount, 0, totalQuestions);
  const starsEarned = clampNumber(params.starsEarned, 0, 3);
  const cleanNama = clampString(profile.nama, 2, 80, 'Murid Jawi');
  const cleanKelas = clampString(profile.kelas, 2, 40, '4 Ibnu Sina');
  const cleanTierTitle = clampString(params.tierTitle, 3, 80, 'Kuiz Jawi');
  const wrongTopics = toStringArray(Array.from(new Set(params.wrongTopics)), 15, 60);
  const wrongQuestionIds = toStringArray(Array.from(new Set(params.wrongQuestionIds)), 25, 32);

  // Merge weakTopics: keep existing weakTopics unless mastered in this quiz (and not wrong again), add newly missed topics
  const clearedSet = new Set(params.correctTopics.filter((t) => !wrongTopics.includes(t)));
  const mergedWeakTopics = toStringArray(
    Array.from(new Set([...profile.weakTopics.filter((t) => !clearedSet.has(t)), ...wrongTopics])),
    15,
    60,
  );

  const nextTier1 = params.tier === 1 ? Math.max(profile.tier1Best, score) : profile.tier1Best;
  const nextTier2 = params.tier === 2 ? Math.max(profile.tier2Best, score) : profile.tier2Best;
  const nextTier3 = params.tier === 3 ? Math.max(profile.tier3Best, score) : profile.tier3Best;
  const nextStars = clampNumber(profile.totalStars + starsEarned, 0, 10000);

  const updatedProfile: StudentProfile = {
    ...profile,
    tier1Best: nextTier1,
    tier2Best: nextTier2,
    tier3Best: nextTier3,
    totalStars: nextStars,
    weakTopics: mergedWeakTopics,
    lastModule: `Kuiz Peringkat ${params.tier}`,
    updatedAtMs: Date.now(),
  };

  const attemptId = sanitizeId(`att_${profile.uid}_${Date.now()}_${Math.floor(Math.random() * 1000)}`);
  const localAttempt: QuizAttemptRecord = {
    id: attemptId,
    uid: profile.uid,
    nama: cleanNama,
    kelas: cleanKelas,
    tier: params.tier,
    tierTitle: cleanTierTitle,
    score,
    correctCount,
    totalQuestions,
    starsEarned,
    wrongTopics,
    wrongQuestionIds,
    createdAtMs: Date.now(),
    source: profile.isCloudSynced ? 'cloud' : 'local',
  };

  if (profile.isCloudSynced && auth.currentUser?.uid === profile.uid) {
    try {
      await setDoc(doc(db, 'quizAttempts', attemptId), {
        uid: profile.uid,
        nama: cleanNama,
        kelas: cleanKelas,
        tier: params.tier,
        tierTitle: cleanTierTitle,
        score,
        correctCount,
        totalQuestions,
        starsEarned,
        wrongTopics,
        wrongQuestionIds,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `quizAttempts/${attemptId}`);
    }

    try {
      await updateDoc(doc(db, 'students', profile.uid), {
        tier1Best: nextTier1,
        tier2Best: nextTier2,
        tier3Best: nextTier3,
        totalStars: nextStars,
        weakTopics: mergedWeakTopics,
        lastModule: `Kuiz Peringkat ${params.tier}`,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `students/${profile.uid}`);
    }
  } else {
    saveLocalAttempt(localAttempt);
    const profiles = getLocalProfiles();
    const idx = profiles.findIndex((p) => p.uid === profile.uid);
    if (idx !== -1) {
      profiles[idx] = updatedProfile;
      saveLocalProfiles(profiles);
    }
  }

  return { updatedProfile, attempt: localAttempt };
}

export async function adminUpdateStudentFeedback(
  student: StudentProfile,
  payload: {
    kelas?: string;
    teacherNote?: string;
    assignedFocus?: string;
    resetScores?: boolean;
  },
): Promise<void> {
  const nextKelas = payload.kelas ? clampString(payload.kelas, 2, 40, student.kelas) : student.kelas;
  const nextNote = payload.teacherNote !== undefined ? payload.teacherNote.trim().slice(0, 280) : (student.teacherNote || '');
  const nextFocus = payload.assignedFocus !== undefined ? payload.assignedFocus.trim().slice(0, 80) : (student.assignedFocus || '');

  if (student.isCloudSynced) {
    const path = `students/${student.uid}`;
    const updateBody: Record<string, unknown> = {
      kelas: nextKelas,
      teacherNote: nextNote,
      assignedFocus: nextFocus,
      updatedAt: serverTimestamp(),
    };
    if (payload.resetScores) {
      updateBody.tier1Best = 0;
      updateBody.tier2Best = 0;
      updateBody.tier3Best = 0;
      updateBody.totalStars = 0;
      updateBody.weakTopics = [];
    }
    try {
      await updateDoc(doc(db, 'students', student.uid), updateBody);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const profiles = getLocalProfiles();
    const idx = profiles.findIndex((p) => p.uid === student.uid);
    if (idx !== -1) {
      profiles[idx] = {
        ...profiles[idx],
        kelas: nextKelas,
        teacherNote: nextNote,
        assignedFocus: nextFocus,
        ...(payload.resetScores
          ? { tier1Best: 0, tier2Best: 0, tier3Best: 0, totalStars: 0, weakTopics: [] }
          : {}),
        updatedAtMs: Date.now(),
      };
      saveLocalProfiles(profiles);
    }
  }
}

export async function deleteStudentRecord(student: StudentProfile): Promise<void> {
  if (student.isCloudSynced) {
    const path = `students/${student.uid}`;
    try {
      await deleteDoc(doc(db, 'students', student.uid));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  } else {
    const remaining = getLocalProfiles().filter((p) => p.uid !== student.uid);
    saveLocalProfiles(remaining);
    if (getActiveLocalProfileId() === student.uid) {
      setActiveLocalProfileId(remaining[0]?.uid || null);
    }
  }
}

export async function fetchActiveAnnouncements(): Promise<AnnouncementRecord[]> {
  if (!auth.currentUser) return [];
  try {
    const q = query(collection(db, 'announcements'), where('active', '==', true), limit(10));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          authorUid: String(data.authorUid || ''),
          authorName: String(data.authorName || 'Guru'),
          title: String(data.title || 'Tugasan Kelas'),
          message: String(data.message || ''),
          targetKelas: String(data.targetKelas || 'Semua Kelas'),
          active: Boolean(data.active),
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch {
    return [];
  }
}

export async function createAnnouncement(params: {
  title: string;
  message: string;
  targetKelas: string;
  authorName: string;
}): Promise<AnnouncementRecord | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const id = sanitizeId(`ann_${Date.now()}_${Math.floor(Math.random() * 1000)}`);
  const title = clampString(params.title, 2, 80, 'Tugasan Jawi');
  const message = clampString(params.message, 3, 280, '');
  const targetKelas = clampString(params.targetKelas, 2, 40, 'Semua Kelas');
  const authorName = clampString(params.authorName, 2, 80, 'Guru Admin');

  try {
    await setDoc(doc(db, 'announcements', id), {
      authorUid: sanitizeId(user.uid),
      authorName,
      title,
      message,
      targetKelas,
      active: true,
      createdAt: serverTimestamp(),
    });
    return {
      id,
      authorUid: user.uid,
      authorName,
      title,
      message,
      targetKelas,
      active: true,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `announcements/${id}`);
  }
}

export async function deleteAnnouncement(id: string): Promise<void> {
  const path = `announcements/${id}`;
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchTeacherDashboardData(): Promise<{
  students: StudentProfile[];
  attempts: QuizAttemptRecord[];
  announcements: AnnouncementRecord[];
  cloudStatus: 'admin_cloud' | 'own_cloud_only' | 'local_only';
  currentUid: string | null;
  currentEmail: string | null;
}> {
  const localStudents = getLocalProfiles();
  const localAttempts = getLocalAttempts();

  const currentUser = auth.currentUser;
  if (!currentUser) {
    return {
      students: localStudents,
      attempts: localAttempts,
      announcements: [],
      cloudStatus: 'local_only',
      currentUid: null,
      currentEmail: null,
    };
  }

  const isAdminUser = await checkIsAdminUser(currentUser);

  try {
    const studentsQuery = isAdminUser
      ? query(collection(db, 'students'), limit(100))
      : query(collection(db, 'students'), where('uid', '==', currentUser.uid), limit(10));

    const attemptsQuery = isAdminUser
      ? query(collection(db, 'quizAttempts'), orderBy('createdAt', 'desc'), limit(120))
      : query(collection(db, 'quizAttempts'), where('uid', '==', currentUser.uid), limit(50));

    const announcementsQuery = isAdminUser
      ? query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(20))
      : query(collection(db, 'announcements'), where('active', '==', true), limit(10));

    const [studentSnap, attemptSnap, announcementSnap] = await Promise.all([
      getDocs(studentsQuery),
      getDocs(attemptsQuery),
      getDocs(announcementsQuery),
    ]);

    const cloudStudents: StudentProfile[] = studentSnap.docs
      .filter((d) => !(isAdminUser && d.id === currentUser.uid))
      .map((d) => hydrateCloudProfile(d.id, d.data()));

    const cloudAttempts: QuizAttemptRecord[] = attemptSnap.docs
      .filter((d) => !(isAdminUser && String(d.data().uid || '') === currentUser.uid))
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          uid: String(data.uid || ''),
          nama: String(data.nama || 'Murid'),
          kelas: String(data.kelas || '4 Ibnu Sina'),
          tier: (clampNumber(data.tier, 1, 3, 1) as 1 | 2 | 3),
          tierTitle: String(data.tierTitle || 'Kuiz Jawi'),
          score: clampNumber(data.score, 0, 100),
          correctCount: clampNumber(data.correctCount, 0, 50),
          totalQuestions: clampNumber(data.totalQuestions, 1, 50, 8),
          starsEarned: clampNumber(data.starsEarned, 0, 3),
          wrongTopics: toStringArray(data.wrongTopics, 15, 60),
          wrongQuestionIds: toStringArray(data.wrongQuestionIds, 25, 32),
          createdAtMs: toMillis(data.createdAt),
          source: 'cloud',
        };
      });

    const announcements: AnnouncementRecord[] = announcementSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          authorUid: String(data.authorUid || ''),
          authorName: String(data.authorName || 'Guru'),
          title: String(data.title || 'Tugasan'),
          message: String(data.message || ''),
          targetKelas: String(data.targetKelas || 'Semua Kelas'),
          active: Boolean(data.active),
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const mergedStudentsMap = new Map<string, StudentProfile>();
    for (const s of localStudents) mergedStudentsMap.set(s.uid, s);
    for (const s of cloudStudents) mergedStudentsMap.set(s.uid, s);

    const mergedAttempts = [...cloudAttempts, ...localAttempts].sort(
      (a, b) => b.createdAtMs - a.createdAtMs,
    );

    return {
      students: Array.from(mergedStudentsMap.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs),
      attempts: mergedAttempts,
      announcements,
      cloudStatus: isAdminUser ? 'admin_cloud' : 'own_cloud_only',
      currentUid: currentUser.uid,
      currentEmail: currentUser.email || null,
    };
  } catch {
    return {
      students: localStudents,
      attempts: localAttempts,
      announcements: [],
      cloudStatus: 'own_cloud_only',
      currentUid: currentUser.uid,
      currentEmail: currentUser.email || null,
    };
  }
}
