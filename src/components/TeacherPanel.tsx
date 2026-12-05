import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Download,
  Eye,
  Lock,
  LogIn,
  Megaphone,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Unlock,
  UserPlus,
  X,
} from 'lucide-react';
import {
  CLASS_LIST,
  JAWI_FLASHCARDS,
  JAWI_LETTERS,
  SPELLING_CHALLENGES,
} from '../data/jawiCurriculum';
import {
  adminUpdateStudentFeedback,
  createAnnouncement,
  createOrUpdateLocalProfile,
  deleteAnnouncement,
  deleteStudentRecord,
  fetchTeacherDashboardData,
} from '../services/studentService';
import { AnnouncementRecord, QuizAttemptRecord, StudentProfile } from '../types';

interface TeacherPanelProps {
  isVerifiedAdmin?: boolean;
  onProfileListUpdated: () => void;
  onRequestGoogleLogin?: () => Promise<void>;
  onAnnouncementsChanged?: () => void;
}

const TEACHER_PIN = '1234';

const FOCUS_OPTIONS = [
  '',
  'Fokus: Huruf Khas Jawi & Audio',
  'Fokus: Suku Kata Terbuka & Tertutup',
  'Fokus: Latihan Ejaan Kanan-ke-Kiri',
  'Fokus: Kad Imbas Imbuhan Tahun 4',
  'Fokus: Kuiz Peringkat 1 (Asas)',
  'Fokus: Kuiz Peringkat 2 (Pertengahan)',
  'Fokus: Kuiz Peringkat 3 (Lanjutan)',
];

function computeUnmasteredSummary(student: StudentProfile): {
  unpassedTiers: string[];
  unmasteredUnits: string[];
  overallCompletionPct: number;
  masteryLevel: 'Perlu Bimbingan' | 'Sedang Maju' | 'Cemerlang';
} {
  const unpassedTiers: string[] = [];
  if (student.tier1Best < 60) unpassedTiers.push('Kuiz Peringkat 1');
  if (student.tier2Best < 70) unpassedTiers.push('Kuiz Peringkat 2');
  if (student.tier3Best < 75) unpassedTiers.push('Kuiz Peringkat 3');

  const masteredSet = new Set(student.masteredCardIds);
  const unitCounts = new Map<string, { total: number; done: number }>();
  for (const card of JAWI_FLASHCARDS) {
    const cur = unitCounts.get(card.unit) || { total: 0, done: 0 };
    cur.total += 1;
    if (masteredSet.has(card.id)) cur.done += 1;
    unitCounts.set(card.unit, cur);
  }
  const unmasteredUnits: string[] = [];
  for (const [unit, counts] of unitCounts.entries()) {
    if (counts.done < counts.total) {
      unmasteredUnits.push(`${unit} (${counts.done}/${counts.total})`);
    }
  }

  const letterRatio = Math.min(1, student.exploredLettersCount / JAWI_LETTERS.length);
  const spellingRatio = Math.min(1, student.spellingCompletedCount / SPELLING_CHALLENGES.length);
  const cardRatio = Math.min(1, student.masteredCount / JAWI_FLASHCARDS.length);
  const quizAvgRatio = (student.tier1Best + student.tier2Best + student.tier3Best) / 300;
  const overallCompletionPct = Math.round(
    (letterRatio * 0.15 + spellingRatio * 0.25 + cardRatio * 0.25 + quizAvgRatio * 0.35) * 100,
  );

  const avgQuiz = (student.tier1Best + student.tier2Best + student.tier3Best) / 3;
  const masteryLevel =
    avgQuiz >= 75 && student.tier3Best >= 75
      ? 'Cemerlang'
      : avgQuiz >= 45 || student.tier1Best >= 60
        ? 'Sedang Maju'
        : 'Perlu Bimbingan';

  return { unpassedTiers, unmasteredUnits, overallCompletionPct, masteryLevel };
}

function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString('ms-MY', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const TeacherPanel: React.FC<TeacherPanelProps> = ({
  isVerifiedAdmin = false,
  onProfileListUpdated,
  onRequestGoogleLogin,
  onAnnouncementsChanged,
}) => {
  const [unlocked, setUnlocked] = useState(isVerifiedAdmin);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [attempts, setAttempts] = useState<QuizAttemptRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [cloudStatus, setCloudStatus] = useState<'admin_cloud' | 'own_cloud_only' | 'local_only'>('local_only');
  const [currentUid, setCurrentUid] = useState<string | null>(null);
  const [currentEmail, setCurrentEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  const [classFilter, setClassFilter] = useState('Semua');
  const [masteryFilter, setMasteryFilter] = useState<'Semua' | 'Perlu Bimbingan' | 'Sedang Maju' | 'Cemerlang'>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'students' | 'attempts' | 'announcements'>('students');
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);

  // Student Detail Modal State
  const [selectedStudent, setSelectedStudent] = useState<StudentProfile | null>(null);
  const [editKelas, setEditKelas] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editFocus, setEditFocus] = useState('');
  const [confirmResetScores, setConfirmResetScores] = useState(false);
  const [savingFeedback, setSavingFeedback] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  // Announcement Form State
  const [annTitle, setAnnTitle] = useState('');
  const [annTarget, setAnnTarget] = useState('Semua Kelas');
  const [annMessage, setAnnMessage] = useState('');
  const [annBusy, setAnnBusy] = useState(false);

  // Quick add passwordless student on device by teacher
  const [newNama, setNewNama] = useState('');
  const [newKelas, setNewKelas] = useState(CLASS_LIST[0]);
  const [addMessage, setAddMessage] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchTeacherDashboardData();
      setStudents(data.students);
      setAttempts(data.attempts);
      setAnnouncements(data.announcements);
      setCloudStatus(data.cloudStatus);
      setCurrentUid(data.currentUid);
      setCurrentEmail(data.currentEmail);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isVerifiedAdmin) {
      setUnlocked(true);
    }
  }, [isVerifiedAdmin]);

  useEffect(() => {
    if (unlocked) {
      void loadData();
    }
  }, [unlocked]);

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === TEACHER_PIN) {
      setUnlocked(true);
      setPinError(null);
      setPinInput('');
    } else {
      setPinError('Kod PIN tidak sah. Sila masukkan PIN 4 digit Guru yang betul.');
    }
  };

  const handleKeypadDigit = (digit: string) => {
    if (pinInput.length >= 4) return;
    const next = pinInput + digit;
    setPinInput(next);
    setPinError(null);
    if (next.length === 4) {
      if (next === TEACHER_PIN) {
        setUnlocked(true);
        setPinInput('');
      } else {
        setPinError('Kod PIN tidak sah. Cuba lagi.');
        setPinInput('');
      }
    }
  };

  const handleCopyUid = async () => {
    if (!currentUid) return;
    try {
      await navigator.clipboard.writeText(currentUid);
      setCopiedUid(true);
      globalThis.setTimeout(() => setCopiedUid(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleGoogleLoginFromPanel = async () => {
    if (!onRequestGoogleLogin) return;
    await onRequestGoogleLogin();
    await loadData();
  };

  const handleDeleteStudent = async (student: StudentProfile) => {
    await deleteStudentRecord(student);
    setConfirmDeleteUid(null);
    if (selectedStudent?.uid === student.uid) setSelectedStudent(null);
    onProfileListUpdated();
    await loadData();
  };

  const openStudentModal = (student: StudentProfile) => {
    setSelectedStudent(student);
    setEditKelas(student.kelas);
    setEditNote(student.teacherNote || '');
    setEditFocus(student.assignedFocus || '');
    setConfirmResetScores(false);
    setFeedbackNotice(null);
  };

  const handleSaveStudentFeedback = async (resetScores = false) => {
    if (!selectedStudent) return;
    setSavingFeedback(true);
    setFeedbackNotice(null);
    try {
      await adminUpdateStudentFeedback(selectedStudent, {
        kelas: editKelas,
        teacherNote: editNote,
        assignedFocus: editFocus,
        resetScores,
      });
      setConfirmResetScores(false);
      setFeedbackNotice(
        resetScores
          ? 'Markah kuiz murid telah diset semula dan catatan disimpan.'
          : 'Catatan guru & sasaran latihan berjaya disimpan.',
      );
      await loadData();
      // Refresh selected student snapshot
      const refreshed = (await fetchTeacherDashboardData()).students.find(
        (s) => s.uid === selectedStudent.uid,
      );
      if (refreshed) setSelectedStudent(refreshed);
    } finally {
      setSavingFeedback(false);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (annTitle.trim().length < 2 || annMessage.trim().length < 3) return;
    setAnnBusy(true);
    try {
      await createAnnouncement({
        title: annTitle,
        message: annMessage,
        targetKelas: annTarget,
        authorName: currentEmail?.split('@')[0] || 'Guru Admin',
      });
      setAnnTitle('');
      setAnnMessage('');
      onAnnouncementsChanged?.();
      await loadData();
    } finally {
      setAnnBusy(false);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    await deleteAnnouncement(id);
    onAnnouncementsChanged?.();
    await loadData();
  };

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const matchClass = classFilter === 'Semua' || s.kelas === classFilter;
      const summary = computeUnmasteredSummary(s);
      const matchMastery = masteryFilter === 'Semua' || summary.masteryLevel === masteryFilter;
      const matchSearch =
        searchQuery.trim() === '' ||
        s.nama.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.kelas.toLowerCase().includes(searchQuery.toLowerCase());
      return matchClass && matchMastery && matchSearch;
    });
  }, [students, classFilter, masteryFilter, searchQuery]);

  const filteredAttempts = useMemo(() => {
    return attempts.filter((a) => {
      const matchClass = classFilter === 'Semua' || a.kelas === classFilter;
      const matchSearch =
        searchQuery.trim() === '' ||
        a.nama.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.tierTitle.toLowerCase().includes(searchQuery.toLowerCase());
      return matchClass && matchSearch;
    });
  }, [attempts, classFilter, searchQuery]);

  // Class-wide Weak Topic Analytics
  const topicWeaknessStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of filteredStudents) {
      for (const topic of s.weakTopics) {
        counts.set(topic, (counts.get(topic) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [filteredStudents]);

  const kpis = useMemo(() => {
    const totalStudents = filteredStudents.length;
    const totalAttempts = filteredAttempts.length;
    const avgScore =
      totalAttempts > 0
        ? Math.round(filteredAttempts.reduce((sum, a) => sum + a.score, 0) / totalAttempts)
        : 0;
    const needSupport = filteredStudents.filter(
      (s) => computeUnmasteredSummary(s).masteryLevel === 'Perlu Bimbingan',
    ).length;
    return { totalStudents, totalAttempts, avgScore, needSupport };
  }, [filteredStudents, filteredAttempts]);

  const handleAddStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newNama.trim();
    if (clean.length < 2) return;
    createOrUpdateLocalProfile(clean, newKelas);
    setNewNama('');
    setAddMessage(`Profil ${clean} (${newKelas}) berjaya ditambah pada peranti ini.`);
    onProfileListUpdated();
    void loadData();
  };

  const handleExportCsv = () => {
    const headers = [
      'Nama Murid',
      'Kelas',
      'Terakhir Aktif',
      'Modul Terakhir',
      'Huruf (/37)',
      'Suku Kata Dibina',
      'Ejaan RTL (/12)',
      'Kad Imbas (/20)',
      'Peringkat 1 (%)',
      'Peringkat 2 (%)',
      'Peringkat 3 (%)',
      'Jumlah Bintang',
      'Topik Belum Dikuasai',
    ];
    const rows = filteredStudents.map((s) => [
      `"${s.nama.replace(/"/g, '""')}"`,
      `"${s.kelas.replace(/"/g, '""')}"`,
      `"${formatDateTime(s.updatedAtMs)}"`,
      `"${s.lastModule}"`,
      s.exploredLettersCount,
      s.syllablesBuiltCount,
      s.spellingCompletedCount,
      s.masteredCount,
      s.tier1Best,
      s.tier2Best,
      s.tier3Best,
      s.totalStars,
      `"${(s.weakTopics.length > 0 ? s.weakTopics.join('; ') : 'Tiada rekod kelemahan').replace(/"/g, '""')}"`,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-admin-pintar-jawi.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!unlocked) {
    return (
      <section aria-labelledby="guru-pin-heading" className="max-w-md mx-auto py-6">
        <div className="bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl p-6 sm:p-8 text-center space-y-6 shadow-sm">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#145A43]/10 text-[#145A43]">
            <Lock className="w-6 h-6" />
          </div>

          <div>
            <p className="text-xs font-medium text-[#6B5B4B]">Akses Terhad Pendidik</p>
            <h2 id="guru-pin-heading" className="font-display text-2xl font-semibold text-[#231B15] mt-1">
              Panel Guru & Admin Pintar Jawi
            </h2>
            <p className="text-xs text-[#6B5B4B] mt-2 leading-relaxed">
              Masukkan PIN keselamatan 4 digit untuk memantau siapa yang masuk, markah kuiz, kemajuan modul, dan topik yang belum dikuasai murid.
            </p>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-4">
            <div className="flex justify-center gap-3">
              {[0, 1, 2, 3].map((slot) => (
                <div
                  key={slot}
                  className={`w-12 h-14 rounded-xl border flex items-center justify-center text-xl font-semibold tabular-nums ${
                    pinInput[slot]
                      ? 'border-[#145A43] bg-[#145A43]/8 text-[#145A43]'
                      : 'border-[#DFD2B8] bg-[#FBF7EE] text-[#6B5B4B]'
                  }`}
                >
                  {pinInput[slot] ? '•' : ''}
                </div>
              ))}
            </div>

            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinInput}
              onChange={(e) => {
                setPinError(null);
                setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
              }}
              placeholder="Taip PIN 4 digit"
              aria-label="Masukkan PIN Panel Guru"
              className="w-full text-center px-4 py-2.5 rounded-xl border border-[#DFD2B8] bg-[#FBF7EE] text-sm tracking-widest text-[#231B15] focus:outline-none focus:ring-2 focus:ring-[#145A43]/30"
            />

            <div className="grid grid-cols-3 gap-2 max-w-[240px] mx-auto">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Padam', '0', 'Masuk'].map((key) => {
                if (key === 'Padam') {
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPinInput((p) => p.slice(0, -1))}
                      className="py-2.5 rounded-xl border border-[#DFD2B8] bg-[#F4EDE0]/60 text-xs font-medium text-[#6B5B4B] hover:bg-[#F4EDE0] cursor-pointer"
                    >
                      Padam
                    </button>
                  );
                }
                if (key === 'Masuk') {
                  return (
                    <button
                      key={key}
                      type="submit"
                      className="py-2.5 rounded-xl bg-[#145A43] text-white text-xs font-semibold hover:bg-[#0E4432] cursor-pointer"
                    >
                      Buka
                    </button>
                  );
                }
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleKeypadDigit(key)}
                    className="py-2.5 rounded-xl border border-[#DFD2B8] bg-[#FFFDF8] text-sm font-semibold text-[#231B15] hover:bg-[#F4EDE0] tabular-nums cursor-pointer"
                  >
                    {key}
                  </button>
                );
              })}
            </div>

            {pinError && (
              <p className="text-xs font-medium text-[#9F2B2B] bg-[#9F2B2B]/8 border border-[#9F2B2B]/20 rounded-lg px-3 py-2">
                {pinError}
              </p>
            )}
          </form>
        </div>
      </section>
    );
  }

  const selectedAttempts = selectedStudent
    ? attempts.filter((a) => a.uid === selectedStudent.uid)
    : [];
  const selectedSummary = selectedStudent ? computeUnmasteredSummary(selectedStudent) : null;

  return (
    <section aria-labelledby="panel-guru-heading" className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#6B5B4B]">
            Pusat Kawalan Admin & Guru ·{' '}
            {cloudStatus === 'admin_cloud'
              ? 'Segerak Awan Pentadbir Aktif (pintar-jawi)'
              : cloudStatus === 'own_cloud_only'
                ? 'Akaun Google Belum Berdaftar Sebagai Admin'
                : 'Log Masuk Google Diperlukan Untuk Rekod Awan'}
          </p>
          <h2 id="panel-guru-heading" className="font-display text-2xl sm:text-3xl font-semibold text-[#231B15] mt-1">
            Pemantauan Murid, Markah & Penguasaan Topik
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DFD2B8] bg-[#FFFDF8] text-xs font-semibold text-[#231B15] hover:bg-[#F4EDE0] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat Semula
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DFD2B8] bg-[#FFFDF8] text-xs font-semibold text-[#231B15] hover:bg-[#F4EDE0] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#145A43]" />
            Eksport Laporan CSV
          </button>
          <button
            type="button"
            onClick={() => setUnlocked(false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#231B15] text-white text-xs font-semibold hover:bg-[#231B15]/90 cursor-pointer"
          >
            <Unlock className="w-3.5 h-3.5" />
            Kunci Panel
          </button>
        </div>
      </div>

      {/* Admin Verification Banner */}
      <div className="bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl p-5 space-y-3">
        {cloudStatus === 'admin_cloud' ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-[#231B15]">
              <ShieldCheck className="w-4 h-4 text-[#145A43] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#145A43]">
                  Akses Guru Pentadbir Disahkan ({currentEmail})
                </p>
                <p className="text-[#6B5B4B] mt-0.5">
                  Anda dapat melihat siapa yang masuk, markah terkini, sejauh mana modul disiapkan, topik belum dikuasai, serta menghantar pesanan terus kepada murid.
                </p>
              </div>
            </div>
            {currentUid && (
              <button
                type="button"
                onClick={() => void handleCopyUid()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DFD2B8] bg-[#FBF7EE] text-[11px] font-medium text-[#231B15] hover:bg-[#F4EDE0] shrink-0 cursor-pointer"
              >
                {copiedUid ? <Check className="w-3.5 h-3.5 text-[#145A43]" /> : <Copy className="w-3.5 h-3.5 text-[#6B5B4B]" />}
                {copiedUid ? 'UID Disalin' : `UID: ${currentUid.slice(0, 10)}...`}
              </button>
            )}
          </div>
        ) : cloudStatus === 'own_cloud_only' ? (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-[#231B15]">
                <ShieldCheck className="w-4 h-4 text-[#B47B2B] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    Log masuk sebagai {currentEmail} · Belum didaftarkan dalam koleksi <code className="font-mono">admins</code>
                  </p>
                  <p className="text-[#6B5B4B] mt-0.5 leading-relaxed">
                    Salin UID anda dan cipta dokumen di koleksi <code className="font-mono text-[#231B15]">admins/{currentUid}</code> dalam Firestore, kemudian tekan Muat Semula.
                  </p>
                </div>
              </div>
              {currentUid && (
                <button
                  type="button"
                  onClick={() => void handleCopyUid()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#145A43] text-white text-xs font-semibold hover:bg-[#0E4432] shrink-0 cursor-pointer"
                >
                  {copiedUid ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedUid ? 'UID Disalin' : 'Salin UID Admin'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-2.5 text-xs text-[#231B15]">
              <ShieldCheck className="w-4 h-4 text-[#B47B2B] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Guru Belum Log Masuk Google</p>
                <p className="text-[#6B5B4B] mt-0.5">
                  Log masuk dengan akaun Google Admin anda untuk memuat turun rekod semua murid daripada projek <strong>pintar-jawi</strong>.
                </p>
              </div>
            </div>
            {onRequestGoogleLogin && (
              <button
                type="button"
                onClick={() => void handleGoogleLoginFromPanel()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#145A43] text-white text-xs font-semibold hover:bg-[#0E4432] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                Log Masuk Google Guru
              </button>
            )}
          </div>
        )}
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Murid Masuk & Berdaftar', value: `${kpis.totalStudents}` },
          { label: 'Percubaan Kuiz Direkod', value: `${kpis.totalAttempts}` },
          { label: 'Purata Markah Kuiz', value: `${kpis.avgScore}%` },
          { label: 'Murid Perlu Bimbingan', value: `${kpis.needSupport}` },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl p-5">
            <p className="text-xs text-[#6B5B4B]">{kpi.label}</p>
            <p className="font-display text-3xl font-semibold text-[#231B15] mt-1 tabular-nums">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Class-Wide Weak Topics Summary */}
      {topicWeaknessStats.length > 0 && (
        <div className="bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#231B15]">
            <AlertCircle className="w-4 h-4 text-[#9F2B2B]" />
            <span>Topik Yang Paling Ramai Murid Belum Kuasai</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {topicWeaknessStats.map(([topic, count]) => (
              <div
                key={topic}
                className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#FBF7EE] border border-[#DFD2B8] text-xs"
              >
                <span className="font-medium text-[#231B15]">{topic}</span>
                <span className="font-semibold text-[#9F2B2B] tabular-nums">
                  {count} murid perlu latih tubi
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Tabs & Filters */}
      <div className="bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-[#DFD2B8] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F4EDE0] border border-[#DFD2B8] rounded-xl w-fit">
            <button
              type="button"
              onClick={() => setActiveTab('students')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                activeTab === 'students'
                  ? 'bg-[#FFFDF8] text-[#145A43] shadow-xs'
                  : 'text-[#6B5B4B] hover:text-[#231B15]'
              }`}
            >
              Senarai & Kemajuan Murid ({filteredStudents.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('attempts')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                activeTab === 'attempts'
                  ? 'bg-[#FFFDF8] text-[#145A43] shadow-xs'
                  : 'text-[#6B5B4B] hover:text-[#231B15]'
              }`}
            >
              Sejarah Kuiz & Kesalahan ({filteredAttempts.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('announcements')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                activeTab === 'announcements'
                  ? 'bg-[#FFFDF8] text-[#145A43] shadow-xs'
                  : 'text-[#6B5B4B] hover:text-[#231B15]'
              }`}
            >
              Tugasan & Pengumuman ({announcements.length})
            </button>
          </div>

          {activeTab !== 'announcements' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[#6B5B4B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama murid..."
                  className="pl-9 pr-3.5 py-2 rounded-xl border border-[#DFD2B8] bg-[#FBF7EE] text-xs text-[#231B15] focus:outline-none focus:ring-2 focus:ring-[#145A43]/30"
                />
              </div>

              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                aria-label="Tapis mengikut kelas"
                className="px-3 py-2 rounded-xl border border-[#DFD2B8] bg-[#FBF7EE] text-xs text-[#231B15]"
              >
                <option value="Semua">Semua Kelas</option>
                {CLASS_LIST.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>

              {activeTab === 'students' && (
                <select
                  value={masteryFilter}
                  onChange={(e) =>
                    setMasteryFilter(
                      e.target.value as 'Semua' | 'Perlu Bimbingan' | 'Sedang Maju' | 'Cemerlang',
                    )
                  }
                  aria-label="Tapis tahap penguasaan"
                  className="px-3 py-2 rounded-xl border border-[#DFD2B8] bg-[#FBF7EE] text-xs text-[#231B15]"
                >
                  <option value="Semua">Semua Tahap</option>
                  <option value="Perlu Bimbingan">Perlu Bimbingan</option>
                  <option value="Sedang Maju">Sedang Maju</option>
                  <option value="Cemerlang">Cemerlang</option>
                </select>
              )}
            </div>
          )}
        </div>

        {/* Tab 1: Students Progress & Weaknesses */}
        {activeTab === 'students' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4EDE0]/60 text-[11px] font-semibold text-[#6B5B4B] border-b border-[#DFD2B8]">
                  <th className="py-3 px-5">Murid & Terakhir Masuk</th>
                  <th className="py-3 px-4">Sampai Mana Dibuat</th>
                  <th className="py-3 px-4 text-right">Markah Kuiz (P1/P2/P3)</th>
                  <th className="py-3 px-4">Belum Dikuasai</th>
                  <th className="py-3 px-4">Tahap</th>
                  <th className="py-3 px-5 text-right">Tindakan Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFD2B8]/60 text-sm">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-[#6B5B4B]">
                      Tiada rekod murid ditemui. Minta murid log masuk menggunakan Google untuk melihat kemajuan mereka di sini.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((s) => {
                    const summary = computeUnmasteredSummary(s);
                    return (
                      <tr key={s.uid} className="hover:bg-[#FBF7EE]/80 align-top">
                        <td className="py-3.5 px-5">
                          <p className="font-semibold text-[#231B15]">{s.nama}</p>
                          <p className="text-xs text-[#6B5B4B] mt-0.5">
                            {s.kelas} · Aktif: {formatDateTime(s.updatedAtMs)}
                          </p>
                          <p className="text-[11px] text-[#145A43] mt-0.5">
                            Modul terakhir: {s.lastModule}
                          </p>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="w-40 space-y-1.5">
                            <div className="flex items-center justify-between text-xs tabular-nums">
                              <span className="text-[#6B5B4B]">Keseluruhan</span>
                              <span className="font-semibold text-[#145A43]">{summary.overallCompletionPct}%</span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-[#E2D5BE] overflow-hidden">
                              <div
                                className="h-full bg-[#145A43]"
                                style={{ width: `${summary.overallCompletionPct}%` }}
                              />
                            </div>
                            <p className="text-[11px] text-[#6B5B4B] tabular-nums">
                              Huruf {s.exploredLettersCount}/37 · Ejaan {s.spellingCompletedCount}/12 · Kad {s.masteredCount}/20
                            </p>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right tabular-nums">
                          <p className="font-semibold text-[#231B15]">
                            {s.tier1Best}% · {s.tier2Best}% · {s.tier3Best}%
                          </p>
                          <p className="text-xs text-[#B47B2B] mt-0.5">{s.totalStars} Bintang</p>
                        </td>

                        <td className="py-3.5 px-4 max-w-[240px]">
                          {s.weakTopics.length > 0 ? (
                            <p className="text-xs text-[#9F2B2B] font-medium leading-relaxed">
                              {s.weakTopics.slice(0, 3).join(' · ')}
                              {s.weakTopics.length > 3 ? ` (+${s.weakTopics.length - 3} lagi)` : ''}
                            </p>
                          ) : summary.unpassedTiers.length > 0 ? (
                            <p className="text-xs text-[#6B5B4B]">
                              Belum lulus: {summary.unpassedTiers.join(', ')}
                            </p>
                          ) : (
                            <p className="text-xs text-[#145A43] font-medium">Semua peringkat lulus</p>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`text-xs font-semibold ${
                              summary.masteryLevel === 'Cemerlang'
                                ? 'text-[#145A43]'
                                : summary.masteryLevel === 'Sedang Maju'
                                  ? 'text-[#B47B2B]'
                                  : 'text-[#9F2B2B]'
                            }`}
                          >
                            {summary.masteryLevel}
                          </span>
                        </td>

                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openStudentModal(s)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DFD2B8] bg-[#FBF7EE] text-xs font-semibold text-[#145A43] hover:bg-[#145A43] hover:text-white transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Laporan
                            </button>
                            {(cloudStatus === 'admin_cloud' || !s.isCloudSynced) && (
                              confirmDeleteUid === s.uid ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteStudent(s)}
                                    className="px-2 py-1 rounded bg-[#9F2B2B] text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    Padam
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUid(null)}
                                    className="px-2 py-1 rounded border border-[#DFD2B8] text-[11px] text-[#6B5B4B] cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUid(s.uid)}
                                  aria-label={`Padam rekod ${s.nama}`}
                                  className="p-1.5 rounded-lg text-[#6B5B4B] hover:text-[#9F2B2B] hover:bg-[#9F2B2B]/8 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: Quiz Attempts & Mistakes */}
        {activeTab === 'attempts' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4EDE0]/60 text-[11px] font-semibold text-[#6B5B4B] border-b border-[#DFD2B8]">
                  <th className="py-3 px-5">Nama Murid</th>
                  <th className="py-3 px-4">Kelas</th>
                  <th className="py-3 px-4">Peringkat Kuiz</th>
                  <th className="py-3 px-4 text-right">Markah</th>
                  <th className="py-3 px-4">Topik Yang Salah</th>
                  <th className="py-3 px-5 text-right">Masa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFD2B8]/60 text-sm">
                {filteredAttempts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-[#6B5B4B]">
                      Tiada rekod percubaan kuiz direkodkan lagi.
                    </td>
                  </tr>
                ) : (
                  filteredAttempts.map((a) => (
                    <tr key={a.id} className="hover:bg-[#FBF7EE]/80">
                      <td className="py-3.5 px-5 font-medium text-[#231B15]">{a.nama}</td>
                      <td className="py-3.5 px-4 text-xs text-[#6B5B4B]">{a.kelas}</td>
                      <td className="py-3.5 px-4 text-xs text-[#231B15]">{a.tierTitle}</td>
                      <td className="py-3.5 px-4 text-right tabular-nums font-semibold text-[#145A43]">
                        {a.score}% ({a.correctCount}/{a.totalQuestions})
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {a.wrongTopics && a.wrongTopics.length > 0 ? (
                          <span className="text-[#9F2B2B] font-medium">
                            {a.wrongTopics.join(' · ')}
                          </span>
                        ) : (
                          <span className="text-[#145A43]">Semua topik tepat</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right tabular-nums text-xs text-[#6B5B4B]">
                        {formatDateTime(a.createdAtMs)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: Class Announcements & Assignments */}
        {activeTab === 'announcements' && (
          <div className="p-6 space-y-6">
            {cloudStatus !== 'admin_cloud' ? (
              <p className="text-xs text-[#6B5B4B]">
                Sila log masuk dengan akaun Google Admin yang disahkan untuk menghantar tugasan & pengumuman kepada murid.
              </p>
            ) : (
              <form onSubmit={handleCreateAnnouncement} className="p-5 rounded-xl bg-[#FBF7EE] border border-[#DFD2B8] space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#231B15]">
                  <Megaphone className="w-4 h-4 text-[#145A43]" />
                  <span>Hantar Tugasan / Pengumuman Baharu Kepada Murid</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label htmlFor="ann-title" className="block text-xs font-medium text-[#6B5B4B] mb-1">
                      Tajuk Tugasan / Pengumuman
                    </label>
                    <input
                      id="ann-title"
                      type="text"
                      maxLength={80}
                      value={annTitle}
                      onChange={(e) => setAnnTitle(e.target.value)}
                      placeholder="Contoh: Tugasan Minggu 3 - Suku Kata Tertutup"
                      className="w-full px-3.5 py-2 rounded-xl border border-[#DFD2B8] bg-[#FFFDF8] text-sm text-[#231B15]"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="ann-target" className="block text-xs font-medium text-[#6B5B4B] mb-1">
                      Sasaran Kelas
                    </label>
                    <select
                      id="ann-target"
                      value={annTarget}
                      onChange={(e) => setAnnTarget(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-[#DFD2B8] bg-[#FFFDF8] text-sm text-[#231B15]"
                    >
                      <option value="Semua Kelas">Semua Kelas</option>
                      {CLASS_LIST.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="ann-msg" className="block text-xs font-medium text-[#6B5B4B] mb-1">
                    Arahan Tugasan
                  </label>
                  <textarea
                    id="ann-msg"
                    rows={2}
                    maxLength={280}
                    value={annMessage}
                    onChange={(e) => setAnnMessage(e.target.value)}
                    placeholder="Contoh: Sila lengkapkan Ejaan Kanan-ke-Kiri dan capai sekurang-kurangnya 70% dalam Kuiz Peringkat 2 sebelum hari Jumaat."
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DFD2B8] bg-[#FFFDF8] text-sm text-[#231B15]"
                    required
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={annBusy}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#145A43] text-white text-xs font-semibold hover:bg-[#0E4432] cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Siarkan Tugasan
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-[#6B5B4B]">
                Senarai Tugasan & Pengumuman Aktif
              </h3>
              {announcements.length === 0 ? (
                <p className="text-xs text-[#6B5B4B] py-4">Tiada pengumuman aktif buat masa ini.</p>
              ) : (
                announcements.map((ann) => (
                  <div
                    key={ann.id}
                    className="flex items-start justify-between gap-4 p-4 rounded-xl bg-[#FBF7EE] border border-[#DFD2B8]"
                  >
                    <div className="space-y-1">
                      <p className="text-xs text-[#6B5B4B]">
                        {ann.targetKelas} · {formatDateTime(ann.createdAtMs)}
                      </p>
                      <p className="text-sm font-semibold text-[#231B15]">{ann.title}</p>
                      <p className="text-xs text-[#231B15]/85 leading-relaxed">{ann.message}</p>
                    </div>
                    {cloudStatus === 'admin_cloud' && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteAnnouncement(ann.id)}
                        aria-label={`Padam pengumuman ${ann.title}`}
                        className="p-1.5 rounded-lg text-[#6B5B4B] hover:text-[#9F2B2B] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Device Roster Quick Add */}
      <form
        onSubmit={handleAddStudent}
        className="bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-end gap-4"
      >
        <div className="flex-1">
          <label htmlFor="guru-add-nama" className="block text-xs font-medium text-[#6B5B4B] mb-1.5">
            Tambah Profil Murid Peranti (Jika Guna Komputer Makmal Tanpa Akaun Google)
          </label>
          <input
            id="guru-add-nama"
            type="text"
            maxLength={80}
            value={newNama}
            onChange={(e) => setNewNama(e.target.value)}
            placeholder="Nama murid (contoh: Nurul Izzah)"
            className="w-full px-3.5 py-2 rounded-xl border border-[#DFD2B8] bg-[#FBF7EE] text-sm text-[#231B15] focus:outline-none focus:ring-2 focus:ring-[#145A43]/30"
          />
        </div>
        <div className="w-full lg:w-52">
          <label htmlFor="guru-add-kelas" className="block text-xs font-medium text-[#6B5B4B] mb-1.5">
            Kelas
          </label>
          <select
            id="guru-add-kelas"
            value={newKelas}
            onChange={(e) => setNewKelas(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-[#DFD2B8] bg-[#FBF7EE] text-sm text-[#231B15]"
          >
            {CLASS_LIST.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#145A43] text-white text-xs font-semibold hover:bg-[#0E4432] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          Daftar Murid
        </button>
      </form>

      {addMessage && (
        <p className="text-xs font-medium text-[#145A43] bg-[#145A43]/8 border border-[#145A43]/25 rounded-xl px-4 py-2.5">
          {addMessage}
        </p>
      )}

      {/* Student Detailed Diagnostic & Admin Action Modal */}
      {selectedStudent && selectedSummary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#231B15]/45 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-detail-title"
        >
          <div className="w-full max-w-2xl bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#DFD2B8] bg-[#F4EDE0]/60">
              <div>
                <h3 id="student-detail-title" className="font-display text-xl font-semibold text-[#231B15]">
                  Laporan Terperinci: {selectedStudent.nama}
                </h3>
                <p className="text-xs text-[#6B5B4B] mt-0.5">
                  {selectedStudent.kelas} · Terakhir aktif: {formatDateTime(selectedStudent.updatedAtMs)} · Modul terakhir: {selectedStudent.lastModule}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                aria-label="Tutup laporan murid"
                className="p-2 rounded-lg text-[#6B5B4B] hover:text-[#231B15] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
              {/* Progress Across All 5 Modules */}
              <div>
                <h4 className="text-xs font-semibold text-[#231B15] mb-3 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-[#145A43]" />
                  Sejauh Mana Murid Ini Telah Belajar
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-[#FBF7EE] border border-[#DFD2B8]">
                    <p className="text-[11px] text-[#6B5B4B]">Huruf Diteroka</p>
                    <p className="text-lg font-semibold text-[#231B15] tabular-nums">
                      {selectedStudent.exploredLettersCount} / {JAWI_LETTERS.length}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FBF7EE] border border-[#DFD2B8]">
                    <p className="text-[11px] text-[#6B5B4B]">Suku Kata Dibina</p>
                    <p className="text-lg font-semibold text-[#231B15] tabular-nums">
                      {selectedStudent.syllablesBuiltCount} kali
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FBF7EE] border border-[#DFD2B8]">
                    <p className="text-[11px] text-[#6B5B4B]">Ejaan RTL</p>
                    <p className="text-lg font-semibold text-[#231B15] tabular-nums">
                      {selectedStudent.spellingCompletedCount} / {SPELLING_CHALLENGES.length}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FBF7EE] border border-[#DFD2B8]">
                    <p className="text-[11px] text-[#6B5B4B]">Kad Imbas</p>
                    <p className="text-lg font-semibold text-[#231B15] tabular-nums">
                      {selectedStudent.masteredCount} / {JAWI_FLASHCARDS.length}
                    </p>
                  </div>
                </div>
              </div>

              {/* What Has Not Been Mastered Yet */}
              <div className="p-4 rounded-xl bg-[#FBF7EE] border border-[#DFD2B8] space-y-2.5">
                <h4 className="text-xs font-semibold text-[#9F2B2B] flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4" />
                  Perkara Yang Belum Dikuasai Murid Ini
                </h4>
                <div className="text-xs text-[#231B15] space-y-1.5 leading-relaxed">
                  <p>
                    <strong>Topik Kuiz Perlu Diperkukuh:</strong>{' '}
                    {selectedStudent.weakTopics.length > 0
                      ? selectedStudent.weakTopics.join(', ')
                      : 'Tiada topik salah direkodkan lagi.'}
                  </p>
                  <p>
                    <strong>Peringkat Kuiz Belum Lulus:</strong>{' '}
                    {selectedSummary.unpassedTiers.length > 0
                      ? selectedSummary.unpassedTiers.join(', ')
                      : 'Semua peringkat kuiz telah lulus!'}
                  </p>
                  <p>
                    <strong>Unit Kad Imbas Belum Habis:</strong>{' '}
                    {selectedSummary.unmasteredUnits.length > 0
                      ? selectedSummary.unmasteredUnits.join(', ')
                      : 'Semua 20 kad imbas telah dikuasai!'}
                  </p>
                </div>
              </div>

              {/* Recent Quiz Attempts for This Student */}
              {selectedAttempts.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-[#231B15] mb-2">
                    Rekod Percubaan Kuiz Terkini ({selectedAttempts.length})
                  </h4>
                  <div className="divide-y divide-[#DFD2B8]/70 border border-[#DFD2B8] rounded-xl bg-[#FBF7EE]">
                    {selectedAttempts.slice(0, 5).map((att) => (
                      <div key={att.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-medium text-[#231B15]">{att.tierTitle}</p>
                          <p className="text-[#6B5B4B]">
                            {att.wrongTopics && att.wrongTopics.length > 0
                              ? `Salah pada: ${att.wrongTopics.join(', ')}`
                              : 'Semua topik dijawab betul'}
                          </p>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <p className="font-semibold text-[#145A43]">{att.score}%</p>
                          <p className="text-[#6B5B4B]">{formatDateTime(att.createdAtMs)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Admin Action Form: Teacher Note, Assigned Focus, Class Edit, Score Reset */}
              <div className="pt-4 border-t border-[#DFD2B8] space-y-4">
                <h4 className="text-xs font-semibold text-[#231B15] flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-[#145A43]" />
                  Tindakan Admin: Catatan Guru & Penetapan Fokus
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="admin-edit-kelas" className="block text-xs font-medium text-[#6B5B4B] mb-1">
                      Tukar Kelas Murid
                    </label>
                    <select
                      id="admin-edit-kelas"
                      value={editKelas}
                      onChange={(e) => setEditKelas(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#DFD2B8] bg-[#FBF7EE] text-xs text-[#231B15]"
                    >
                      {CLASS_LIST.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="admin-edit-focus" className="block text-xs font-medium text-[#6B5B4B] mb-1">
                      Tetapkan Fokus Latihan Murid
                    </label>
                    <select
                      id="admin-edit-focus"
                      value={editFocus}
                      onChange={(e) => setEditFocus(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#DFD2B8] bg-[#FBF7EE] text-xs text-[#231B15]"
                    >
                      {FOCUS_OPTIONS.map((opt) => (
                        <option key={opt || 'none'} value={opt}>
                          {opt || 'Tiada fokus khusus'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="admin-edit-note" className="block text-xs font-medium text-[#6B5B4B] mb-1">
                    Pesanan / Maklum Balas Guru (Dipaparkan pada skrin murid)
                  </label>
                  <textarea
                    id="admin-edit-note"
                    rows={2}
                    maxLength={280}
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="Contoh: Tahniah Amir! Sila ulangkaji topik Imbuhan Tahun 4 dan cuba semula Kuiz Peringkat 3."
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DFD2B8] bg-[#FBF7EE] text-xs text-[#231B15]"
                  />
                </div>

                {feedbackNotice && (
                  <p className="text-xs font-medium text-[#145A43] bg-[#145A43]/8 border border-[#145A43]/25 rounded-lg px-3 py-2">
                    {feedbackNotice}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  {confirmResetScores ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#9F2B2B] font-medium">Set semula markah kuiz murid?</span>
                      <button
                        type="button"
                        disabled={savingFeedback}
                        onClick={() => void handleSaveStudentFeedback(true)}
                        className="px-3 py-1.5 rounded-lg bg-[#9F2B2B] text-white text-xs font-semibold cursor-pointer"
                      >
                        Ya, Set Semula
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetScores(false)}
                        className="px-3 py-1.5 rounded-lg border border-[#DFD2B8] text-xs text-[#6B5B4B] cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmResetScores(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#9F2B2B]/30 text-xs font-medium text-[#9F2B2B] hover:bg-[#9F2B2B]/8 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Set Semula Markah Kuiz
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={savingFeedback}
                    onClick={() => void handleSaveStudentFeedback(false)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#145A43] text-white text-xs font-semibold hover:bg-[#0E4432] cursor-pointer"
                  >
                    Simpan Catatan & Fokus
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
