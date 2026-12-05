export type AuthMode = 'google' | 'profil_kelas';

export interface StudentProfile {
  uid: string;
  nama: string;
  kelas: string;
  email?: string;
  authMode: AuthMode;
  tier1Best: number;
  tier2Best: number;
  tier3Best: number;
  totalStars: number;
  masteredCount: number;
  masteredCardIds: string[];
  exploredLettersCount: number;
  syllablesBuiltCount: number;
  spellingCompletedIds: string[];
  spellingCompletedCount: number;
  weakTopics: string[];
  lastModule: string;
  teacherNote?: string;
  assignedFocus?: string;
  createdAtMs: number;
  updatedAtMs: number;
  isCloudSynced?: boolean;
}

export interface QuizAttemptRecord {
  id: string;
  uid: string;
  nama: string;
  kelas: string;
  tier: 1 | 2 | 3;
  tierTitle: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  starsEarned: number;
  wrongTopics?: string[];
  wrongQuestionIds?: string[];
  createdAtMs: number;
  source: 'cloud' | 'local';
}

export interface AnnouncementRecord {
  id: string;
  authorUid: string;
  authorName: string;
  title: string;
  message: string;
  targetKelas: string;
  active: boolean;
  createdAtMs: number;
}

export type ActiveSection = 'huruf' | 'sukukata' | 'ejaan' | 'kadimbas' | 'kuiz' | 'guru';
