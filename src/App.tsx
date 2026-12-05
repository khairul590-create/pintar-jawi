/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  BookOpen,
  Lock,
  Megaphone,
  MessageSquare,
  User as UserIcon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FlashcardsDeck } from './components/FlashcardsDeck';
import { LetterExplorer } from './components/LetterExplorer';
import { ProfileModal } from './components/ProfileModal';
import { QuizArena } from './components/QuizArena';
import { RtlSpellingLab } from './components/RtlSpellingLab';
import { SyllableBuilder } from './components/SyllableBuilder';
import { TeacherPanel } from './components/TeacherPanel';
import { JAWI_FLASHCARDS } from './data/jawiCurriculum';
import { auth } from './firebase';
import {
  checkIsAdminUser,
  createOrUpdateLocalProfile,
  fetchActiveAnnouncements,
  fetchOrCreateCloudProfile,
  getActiveLocalProfileId,
  getLocalProfiles,
  recordQuizAttempt,
  setActiveLocalProfileId,
  signInWithGooglePopup,
  signOutGoogle,
  updateStudentFlashcards,
  updateStudentModuleProgress,
} from './services/studentService';
import { ActiveSection, AnnouncementRecord, StudentProfile } from './types';
import { AudioRate, playFeedbackTone } from './utils/jawiAudio';

const HERO_IMAGE = '/src/assets/images/hero_manuscript_jawi_1796466985026.jpg';
const STUDY_IMAGE = '/src/assets/images/manuscript_qalam_study_1796466984721.jpg';

const NAV_ITEMS: { id: ActiveSection; label: string; moduleName: string }[] = [
  { id: 'huruf', label: 'Huruf', moduleName: 'Huruf Jawi' },
  { id: 'sukukata', label: 'Suku Kata', moduleName: 'Pembina Suku Kata' },
  { id: 'ejaan', label: 'Ejaan', moduleName: 'Ejaan Kanan-ke-Kiri' },
  { id: 'kadimbas', label: 'Kad Imbas', moduleName: 'Kad Imbas' },
  { id: 'kuiz', label: 'Kuiz', moduleName: 'Kuiz 3 Peringkat' },
];

function PintarJawiApp() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('huruf');
  const [rateMode, setRateMode] = useState<AudioRate>('normal');
  const [muted, setMuted] = useState(false);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [activeProfile, setActiveProfile] = useState<StudentProfile | null>(null);
  const [localProfiles, setLocalProfiles] = useState<StudentProfile[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [studyImgFailed, setStudyImgFailed] = useState(false);

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingProgressRef = useRef<{
    exploredLettersCount?: number;
    syllablesBuiltCount?: number;
    lastModule?: string;
  }>({});

  const refreshLocalProfiles = useCallback(() => {
    const list = getLocalProfiles();
    setLocalProfiles(list);
    return list;
  }, []);

  const loadAnnouncements = useCallback(async () => {
    const list = await fetchActiveAnnouncements();
    setAnnouncements(list);
  }, []);

  useEffect(() => {
    const list = refreshLocalProfiles();
    const savedId = getActiveLocalProfileId();
    if (savedId) {
      const found = list.find((p) => p.uid === savedId);
      if (found) setActiveProfile(found);
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        try {
          const [adminFlag, activeAnns] = await Promise.all([
            checkIsAdminUser(user),
            fetchActiveAnnouncements(),
          ]);
          setIsAdminUser(adminFlag);
          setAnnouncements(activeAnns);
          if (adminFlag) {
            setActiveProfile(null);
            setActiveSection('guru');
          } else {
            const { profile: cloudProfile } = await fetchOrCreateCloudProfile(user);
            setActiveProfile(cloudProfile);
          }
        } catch {
          // Keep current local state if Firestore error occurs during startup
        }
      } else {
        setIsAdminUser(false);
        setAnnouncements([]);
        const currentList = getLocalProfiles();
        const activeId = getActiveLocalProfileId();
        const fallback = currentList.find((p) => p.uid === activeId) || currentList[0] || null;
        setActiveProfile(fallback);
      }
    });

    return () => {
      unsubscribe();
      if (debounceTimerRef.current) {
        globalThis.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [refreshLocalProfiles]);

  const scheduleProgressSync = useCallback(
    (patch: { exploredLettersCount?: number; syllablesBuiltCount?: number; lastModule?: string }) => {
      if (isAdminUser || !activeProfile) return;
      pendingProgressRef.current = {
        ...pendingProgressRef.current,
        ...patch,
      };

      if (debounceTimerRef.current) {
        globalThis.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = globalThis.setTimeout(async () => {
        const toSave = pendingProgressRef.current;
        pendingProgressRef.current = {};
        const updated = await updateStudentModuleProgress(activeProfile, toSave);
        setActiveProfile(updated);
        if (!updated.isCloudSynced) refreshLocalProfiles();
      }, 2200);
    },
    [activeProfile, isAdminUser, refreshLocalProfiles],
  );

  const handleGoogleLogin = async () => {
    const user = await signInWithGooglePopup();
    const [adminFlag, activeAnns] = await Promise.all([
      checkIsAdminUser(user),
      fetchActiveAnnouncements(),
    ]);
    setIsAdminUser(adminFlag);
    setAnnouncements(activeAnns);
    if (adminFlag) {
      setActiveProfile(null);
      setProfileModalOpen(false);
      setActiveSection('guru');
      const el = document.getElementById('workspace-stage');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      const { profile: cloudProfile, isNew } = await fetchOrCreateCloudProfile(user);
      setActiveProfile(cloudProfile);
      if (!isNew) {
        setProfileModalOpen(false);
      }
    }
  };

  const handleGoogleLogout = async () => {
    await signOutGoogle();
    setIsAdminUser(false);
    setAnnouncements([]);
    const list = refreshLocalProfiles();
    const savedId = getActiveLocalProfileId();
    const localFallback = list.find((p) => p.uid === savedId) || null;
    setActiveProfile(localFallback);
  };

  const handleSaveProfile = async (nama: string, kelas: string) => {
    if (firebaseUser) {
      const { profile: updated } = await fetchOrCreateCloudProfile(firebaseUser, { nama, kelas });
      setActiveProfile(updated);
    } else {
      const existingUid = activeProfile && !activeProfile.isCloudSynced ? activeProfile.uid : undefined;
      const saved = createOrUpdateLocalProfile(nama, kelas, existingUid);
      setActiveProfile(saved);
      refreshLocalProfiles();
    }
  };

  const handleSelectLocalProfile = (profile: StudentProfile) => {
    setActiveLocalProfileId(profile.uid);
    setActiveProfile(profile);
  };

  const handleToggleMastered = async (cardId: string) => {
    playFeedbackTone('click', muted);
    if (isAdminUser) return;
    const currentIds = activeProfile?.masteredCardIds || [];
    const exists = currentIds.includes(cardId);
    const nextIds = exists ? currentIds.filter((id) => id !== cardId) : [...currentIds, cardId];

    if (activeProfile) {
      const updated = await updateStudentFlashcards(activeProfile, nextIds);
      setActiveProfile(updated);
      if (!updated.isCloudSynced) refreshLocalProfiles();
    } else {
      const quick = createOrUpdateLocalProfile('Murid Tahun 4', '4 Ibnu Sina');
      const updated = await updateStudentFlashcards(quick, nextIds);
      setActiveProfile(updated);
      refreshLocalProfiles();
    }
  };

  const handleSpellingWordCompleted = async (challengeId: string) => {
    if (isAdminUser) return;
    const target = activeProfile || createOrUpdateLocalProfile('Murid Tahun 4', '4 Ibnu Sina');
    const updated = await updateStudentModuleProgress(target, {
      spellingCompletedIds: [challengeId],
      lastModule: 'Ejaan Kanan-ke-Kiri',
    });
    setActiveProfile(updated);
    if (!updated.isCloudSynced) refreshLocalProfiles();
  };

  const handleCompleteQuiz = async (params: {
    tier: 1 | 2 | 3;
    tierTitle: string;
    score: number;
    correctCount: number;
    totalQuestions: number;
    starsEarned: number;
    wrongTopics: string[];
    wrongQuestionIds: string[];
    correctTopics: string[];
  }) => {
    if (isAdminUser) return;
    let targetProfile = activeProfile;
    if (!targetProfile) {
      targetProfile = createOrUpdateLocalProfile('Murid Tahun 4', '4 Ibnu Sina');
    }
    const { updatedProfile } = await recordQuizAttempt(targetProfile, params);
    setActiveProfile(updatedProfile);
    if (!updatedProfile.isCloudSynced) {
      refreshLocalProfiles();
    }
  };

  const switchSection = (sec: ActiveSection) => {
    setActiveSection(sec);
    playFeedbackTone('click', muted);
    const navMeta = NAV_ITEMS.find((n) => n.id === sec);
    if (navMeta && activeProfile) {
      scheduleProgressSync({ lastModule: navMeta.moduleName });
    }
    const el = document.getElementById('workspace-stage');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const relevantAnnouncements = announcements.filter(
    (ann) =>
      ann.targetKelas === 'Semua Kelas' ||
      (activeProfile && ann.targetKelas === activeProfile.kelas),
  );

  return (
    <div className="min-h-screen manuscript-grid-bg text-[#231B15] flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[#FFFDF8]/95 backdrop-blur-xs border-b border-[#DFD2B8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#231B15] whitespace-nowrap shrink-0"
          >
            Pintar Jawi
          </a>

          <nav className="hidden md:flex items-center gap-6" aria-label="Navigasi pembelajaran utama">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchSection(item.id)}
                  className={`py-1.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-[#145A43] text-[#145A43]'
                      : 'border-transparent text-[#6B5B4B] hover:text-[#231B15]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#145A43] text-white text-xs font-semibold hover:bg-[#0E4432] transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[190px]"
            >
              <UserIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {isAdminUser
                  ? 'Guru Admin'
                  : activeProfile
                    ? activeProfile.nama
                    : authReady
                      ? 'Log Masuk'
                      : 'Profil'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Manuscript Banner */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-6">
          <div className="bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl overflow-hidden shadow-xs">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <p className="text-xs font-medium text-[#6B5B4B]">
                    Kurikulum Standard Sekolah Rendah (KSSR) · Tahun 4
                  </p>

                  <div className="space-y-2">
                    <div
                      className="font-jawi text-3xl sm:text-4xl text-[#145A43]"
                      dir="rtl"
                      lang="ms-Arab"
                    >
                      ڤينتر جاوي تاهون ٤
                    </div>
                    <h1
                      className="font-display text-3xl sm:text-4xl lg:text-[42px] font-semibold text-[#231B15] leading-tight"
                      style={{ textWrap: 'balance' }}
                    >
                      Kuasa Menulis & Membaca Jawi dengan Tertib Manuskrip Klasik
                    </h1>
                  </div>

                  <p className="text-sm sm:text-base text-[#6B5B4B] leading-relaxed max-w-xl">
                    Terokai 37 huruf Jawi bersama sebutan audio interaktif, bina suku kata terbuka dan tertutup, susun ejaan kanan-ke-kiri, ulang kaji dengan kad imbas, dan uji kecekapan melalui kuiz 3 peringkat.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => switchSection('huruf')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#145A43] text-white text-sm font-semibold hover:bg-[#0E4432] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4" />
                    Mula Belajar Sekarang
                  </button>

                  {isAdminUser ? (
                    <button
                      type="button"
                      onClick={() => switchSection('guru')}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#145A43] bg-[#FBF7EE] text-sm font-semibold text-[#145A43] hover:bg-[#145A43]/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Buka Panel Guru & Admin
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setProfileModalOpen(true)}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#DFD2B8] bg-[#FBF7EE] text-sm font-semibold text-[#231B15] hover:bg-[#F4EDE0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {activeProfile ? `${activeProfile.nama} · ${activeProfile.kelas}` : 'Log Masuk Google'}
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-full bg-[#231B15]">
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMAGE}
                    alt="Manuskrip klasik Jawi terbuka bersama pena kalam dan bekas dakwat tembaga"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover lg:absolute lg:inset-0"
                  />
                ) : (
                  <div className="w-full h-full min-h-[240px] flex flex-col items-center justify-center p-8 bg-[#F4EDE0] text-center">
                    <span className="font-jawi text-6xl text-[#145A43]" dir="rtl">جاوي</span>
                    <p className="text-xs text-[#6B5B4B] mt-2">Warisan Manuskrip Alam Melayu</p>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#231B15]/75 via-[#231B15]/20 to-transparent flex items-end p-6">
                  <div className="text-white">
                    <p className="font-jawi text-2xl leading-snug" dir="rtl" lang="ms-Arab">
                      منونتوت علمو كواجيفن ستياڤ مسلم
                    </p>
                    <p className="text-xs text-white/85 mt-1">
                      “Menuntut ilmu kewajipan setiap muslim” · Fon Noto Naskh Arabic
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Teacher Feedback & Classroom Announcements Strip (when present) */}
          {(activeProfile?.teacherNote || activeProfile?.assignedFocus || relevantAnnouncements.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mt-4">
              {(activeProfile?.teacherNote || activeProfile?.assignedFocus) && (
                <div className="bg-[#FFFDF8] border border-[#145A43]/35 rounded-xl px-4 py-3.5 flex items-start gap-3">
                  <MessageSquare className="w-4 h-4 text-[#145A43] shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <p className="font-semibold text-[#145A43]">
                      Pesanan Guru {activeProfile.assignedFocus ? `· ${activeProfile.assignedFocus}` : ''}
                    </p>
                    {activeProfile.teacherNote && (
                      <p className="text-[#231B15] leading-relaxed">{activeProfile.teacherNote}</p>
                    )}
                  </div>
                </div>
              )}

              {relevantAnnouncements.slice(0, 1).map((ann) => (
                <div
                  key={ann.id}
                  className="bg-[#FFFDF8] border border-[#B47B2B]/40 rounded-xl px-4 py-3.5 flex items-start gap-3"
                >
                  <Megaphone className="w-4 h-4 text-[#B47B2B] shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <p className="font-semibold text-[#231B15]">
                      {ann.title} <span className="font-normal text-[#6B5B4B]">({ann.targetKelas})</span>
                    </p>
                    <p className="text-[#6B5B4B] leading-relaxed">{ann.message}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Full-width 4-Column Workspace Utility & KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mt-4">
            <div className="bg-[#FFFDF8] border border-[#DFD2B8] rounded-xl px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] text-[#6B5B4B]">Profil Aktif</p>
                <p className="text-sm font-semibold text-[#231B15] truncate">
                  {isAdminUser
                    ? `Guru Admin (${firebaseUser?.email || 'khairul590@gmail.com'})`
                    : activeProfile
                      ? `${activeProfile.nama} (${activeProfile.kelas})`
                      : 'Belum Log Masuk'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                className="text-xs font-semibold text-[#145A43] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isAdminUser ? 'Akaun' : activeProfile ? 'Tukar' : 'Log Masuk'}
              </button>
            </div>

            <div className="bg-[#FFFDF8] border border-[#DFD2B8] rounded-xl px-4 py-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] text-[#6B5B4B]">Pencapaian Semasa</p>
                <p className="text-sm font-semibold text-[#231B15] tabular-nums">
                  {activeProfile ? `${activeProfile.totalStars} Bintang · ${activeProfile.masteredCount}/${JAWI_FLASHCARDS.length} Kad` : '0 Bintang · 0/20 Kad'}
                </p>
              </div>
            </div>

            <div className="bg-[#FFFDF8] border border-[#DFD2B8] rounded-xl px-4 py-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] text-[#6B5B4B]">Sebutan Audio</p>
                <p className="text-sm font-semibold text-[#231B15]">
                  {muted ? 'Mod Senyap' : rateMode === 'slow' ? 'Kelajuan Perlahan' : 'Kelajuan Biasa'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setRateMode((r) => (r === 'normal' ? 'slow' : 'normal'))}
                  className="px-2.5 py-1.5 rounded-lg border border-[#DFD2B8] bg-[#FBF7EE] text-xs font-medium text-[#231B15] hover:bg-[#F4EDE0] cursor-pointer"
                >
                  {rateMode === 'normal' ? 'Perlahan' : 'Biasa'}
                </button>
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? 'Aktifkan bunyi' : 'Senyapkan bunyi'}
                  className="p-1.5 rounded-lg border border-[#DFD2B8] bg-[#FBF7EE] text-[#231B15] hover:bg-[#F4EDE0] cursor-pointer"
                >
                  {muted ? <VolumeX className="w-4 h-4 text-[#9F2B2B]" /> : <Volume2 className="w-4 h-4 text-[#145A43]" />}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => switchSection('guru')}
              className={`rounded-xl px-4 py-3.5 border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                activeSection === 'guru'
                  ? 'bg-[#145A43] border-[#145A43] text-white'
                  : 'bg-[#FFFDF8] border-[#DFD2B8] text-[#231B15] hover:bg-[#F4EDE0]'
              }`}
            >
              <div>
                <p className={`text-[11px] ${activeSection === 'guru' ? 'text-white/80' : 'text-[#6B5B4B]'}`}>
                  {isAdminUser ? 'Akses Pentadbir Aktif' : 'Rekod & Pemantauan Kelas'}
                </p>
                <p className="text-sm font-semibold">
                  {isAdminUser ? 'Panel Guru & Admin' : 'Panel Guru (PIN 1234)'}
                </p>
              </div>
              <Lock className={`w-4 h-4 shrink-0 ${activeSection === 'guru' ? 'text-white' : 'text-[#B47B2B]'}`} />
            </button>
          </div>
        </section>

        {/* Workspace Navigation Bar */}
        <div id="workspace-stage" className="max-w-7xl mx-auto px-4 sm:px-6 pt-2 pb-4">
          <div className="flex items-center gap-1.5 p-1.5 bg-[#F4EDE0] border border-[#DFD2B8] rounded-2xl overflow-x-auto">
            {[
              ...NAV_ITEMS,
              { id: 'guru' as const, label: 'Panel Guru', moduleName: 'Panel Guru' },
            ].map((tab) => {
              const active = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchSection(tab.id)}
                  className={`flex-1 min-w-[100px] py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#FFFDF8] text-[#145A43] shadow-xs'
                      : 'text-[#6B5B4B] hover:text-[#231B15]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Learning Module Stage */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 pb-16">
          {activeSection === 'huruf' && (
            <LetterExplorer
              rateMode={rateMode}
              muted={muted}
              initialExploredCount={activeProfile?.exploredLettersCount || 0}
              onLetterExplored={(count) =>
                scheduleProgressSync({ exploredLettersCount: count, lastModule: 'Huruf Jawi' })
              }
            />
          )}
          {activeSection === 'sukukata' && (
            <SyllableBuilder
              rateMode={rateMode}
              muted={muted}
              onSyllableBuilt={() =>
                scheduleProgressSync({
                  syllablesBuiltCount: (activeProfile?.syllablesBuiltCount || 0) + 1,
                  lastModule: 'Pembina Suku Kata',
                })
              }
            />
          )}
          {activeSection === 'ejaan' && (
            <RtlSpellingLab
              rateMode={rateMode}
              muted={muted}
              persistedCompletedIds={activeProfile?.spellingCompletedIds || []}
              onWordCompleted={(challengeId) => void handleSpellingWordCompleted(challengeId)}
            />
          )}
          {activeSection === 'kadimbas' && (
            <FlashcardsDeck
              rateMode={rateMode}
              muted={muted}
              masteredCardIds={activeProfile?.masteredCardIds || []}
              onToggleMastered={(id) => void handleToggleMastered(id)}
            />
          )}
          {activeSection === 'kuiz' && (
            <QuizArena
              activeProfile={activeProfile}
              rateMode={rateMode}
              muted={muted}
              onOpenProfileModal={() => setProfileModalOpen(true)}
              onCompleteQuiz={handleCompleteQuiz}
            />
          )}
          {activeSection === 'guru' && (
            <TeacherPanel
              isVerifiedAdmin={isAdminUser}
              onProfileListUpdated={() => void refreshLocalProfiles()}
              onRequestGoogleLogin={handleGoogleLogin}
              onAnnouncementsChanged={() => void loadAnnouncements()}
            />
          )}
        </div>
      </main>

      {/* Quiet Archival Footer */}
      <footer className="border-t border-[#DFD2B8] bg-[#FFFDF8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            {!studyImgFailed && (
              <img
                src={STUDY_IMAGE}
                alt="Rehal kayu bersama manuskrip Jawi dan kad pembelajaran"
                referrerPolicy="no-referrer"
                onError={() => setStudyImgFailed(true)}
                className="w-16 h-12 rounded-lg object-cover border border-[#DFD2B8] shrink-0"
              />
            )}
            <div>
              <p className="font-display text-sm font-semibold text-[#231B15]">
                Pintar Jawi Tahun 4
              </p>
              <p className="text-xs text-[#6B5B4B]">
                Pembelajaran interaktif tulisan Jawi mengikut silibus KSSR Pendidikan Islam Tahun 4.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-5 text-xs text-[#6B5B4B]">
            <button
              type="button"
              onClick={() => switchSection('huruf')}
              className="hover:text-[#145A43] cursor-pointer"
            >
              Huruf Jawi
            </button>
            <button
              type="button"
              onClick={() => switchSection('kuiz')}
              className="hover:text-[#145A43] cursor-pointer"
            >
              Kuiz 3 Peringkat
            </button>
            <button
              type="button"
              onClick={() => switchSection('guru')}
              className="hover:text-[#145A43] cursor-pointer"
            >
              Panel Guru
            </button>
          </div>
        </div>
      </footer>

      <ProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        activeProfile={activeProfile}
        localProfiles={localProfiles}
        isGoogleSignedIn={Boolean(firebaseUser)}
        googleEmail={firebaseUser?.email}
        googleUid={firebaseUser?.uid}
        isAdminUser={isAdminUser}
        onGoogleLogin={handleGoogleLogin}
        onGoogleLogout={handleGoogleLogout}
        onSaveProfile={handleSaveProfile}
        onSelectLocalProfile={handleSelectLocalProfile}
        onOpenAdminPanel={() => switchSection('guru')}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PintarJawiApp />
    </ErrorBoundary>
  );
}
