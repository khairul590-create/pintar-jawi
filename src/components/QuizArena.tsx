import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, ChevronRight, RotateCcw, Star, Volume2, XCircle } from 'lucide-react';
import { QUIZ_QUESTIONS, QUIZ_TIERS } from '../data/jawiCurriculum';
import { StudentProfile } from '../types';
import { AudioRate, playFeedbackTone, speakJawi } from '../utils/jawiAudio';

interface QuizArenaProps {
  activeProfile: StudentProfile | null;
  rateMode: AudioRate;
  muted: boolean;
  onOpenProfileModal: () => void;
  onCompleteQuiz: (params: {
    tier: 1 | 2 | 3;
    tierTitle: string;
    score: number;
    correctCount: number;
    totalQuestions: number;
    starsEarned: number;
    wrongTopics: string[];
    wrongQuestionIds: string[];
    correctTopics: string[];
  }) => Promise<void>;
}

function hasArabicScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

export const QuizArena: React.FC<QuizArenaProps> = ({
  activeProfile,
  rateMode,
  muted,
  onOpenProfileModal,
  onCompleteQuiz,
}) => {
  const [activeTier, setActiveTier] = useState<1 | 2 | 3 | null>(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answers, setAnswers] = useState<
    { questionId: string; topic: string; chosen: number; correct: number }[]
  >([]);
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);

  const tierQuestions = useMemo(() => {
    if (!activeTier) return [];
    return QUIZ_QUESTIONS.filter((q) => q.tier === activeTier);
  }, [activeTier]);

  const currentQuestion = tierQuestions[questionIndex];
  const tierMeta = QUIZ_TIERS.find((t) => t.tier === activeTier);

  const startTier = (tier: 1 | 2 | 3) => {
    setActiveTier(tier);
    setQuestionIndex(0);
    setSelectedOption(null);
    setAnswers([]);
    setFinished(false);
    playFeedbackTone('click', muted);
  };

  const handleChooseOption = (idx: number) => {
    if (selectedOption !== null || !currentQuestion) return;
    setSelectedOption(idx);
    const isCorrect = idx === currentQuestion.correctIndex;
    playFeedbackTone(isCorrect ? 'success' : 'error', muted);
    setAnswers((prev) => [
      ...prev,
      {
        questionId: currentQuestion.id,
        topic: currentQuestion.topic,
        chosen: idx,
        correct: currentQuestion.correctIndex,
      },
    ]);
  };

  const handleNextQuestion = async () => {
    if (!currentQuestion || !activeTier || !tierMeta) return;
    if (questionIndex < tierQuestions.length - 1) {
      setQuestionIndex((prev) => prev + 1);
      setSelectedOption(null);
      return;
    }

    // Finish quiz
    const correctCount = answers.filter((a) => a.chosen === a.correct).length;
    const total = tierQuestions.length;
    const score = Math.round((correctCount / total) * 100);
    const starsEarned = score >= 85 ? 3 : score >= 65 ? 2 : score >= 50 ? 1 : 0;

    const wrongEntries = answers.filter((a) => a.chosen !== a.correct);
    const wrongTopics = Array.from(new Set(wrongEntries.map((a) => a.topic)));
    const wrongQuestionIds = wrongEntries.map((a) => a.questionId);
    const correctTopics = Array.from(
      new Set(answers.filter((a) => a.chosen === a.correct).map((a) => a.topic)),
    );

    setFinished(true);
    setSaving(true);
    try {
      await onCompleteQuiz({
        tier: activeTier,
        tierTitle: tierMeta.title,
        score,
        correctCount,
        totalQuestions: total,
        starsEarned,
        wrongTopics,
        wrongQuestionIds,
        correctTopics,
      });
    } finally {
      setSaving(false);
    }
  };

  const getBestScoreForTier = (tier: 1 | 2 | 3): number => {
    if (!activeProfile) return 0;
    if (tier === 1) return activeProfile.tier1Best;
    if (tier === 2) return activeProfile.tier2Best;
    return activeProfile.tier3Best;
  };

  // Tier Selection View
  if (!activeTier) {
    return (
      <section aria-labelledby="kuiz-heading" className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#6B5B4B]">
              Penilaian Kendiri KSSR Tahun 4 · 3 Peringkat Penguasaan
            </p>
            <h2 id="kuiz-heading" className="font-display text-2xl sm:text-3xl font-semibold text-[#231B15] mt-1">
              Kuiz Jawi 3 Peringkat
            </h2>
          </div>

          {!activeProfile ? (
            <button
              type="button"
              onClick={onOpenProfileModal}
              className="px-4 py-2 rounded-xl border border-[#145A43] text-[#145A43] text-xs font-semibold hover:bg-[#145A43]/8 transition-colors self-start md:self-auto cursor-pointer"
            >
              Daftar Nama & Kelas Untuk Simpan Skor
            </button>
          ) : (
            <p className="text-xs font-medium text-[#145A43]">
              Murid aktif: <strong>{activeProfile.nama}</strong> ({activeProfile.kelas}) · {activeProfile.totalStars} Bintang
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {QUIZ_TIERS.map((tierInfo) => {
            const best = getBestScoreForTier(tierInfo.tier);
            const passed = best >= tierInfo.passScore;
            return (
              <div
                key={tierInfo.tier}
                className="bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl p-6 flex flex-col justify-between space-y-6"
              >
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-[#6B5B4B]">
                    Peringkat {tierInfo.tier} · 8 Soalan · Lulus {tierInfo.passScore}%
                  </p>
                  <h3 className="font-display text-xl font-semibold text-[#231B15]">
                    {tierInfo.title.replace(/^Peringkat \d+: /, '')}
                  </h3>
                  <p className="text-sm text-[#6B5B4B] leading-relaxed">{tierInfo.subtitle}</p>
                </div>

                <div className="space-y-4 pt-4 border-t border-[#DFD2B8]/70">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#6B5B4B]">Skor Terbaik Anda</span>
                    <span className={`font-semibold tabular-nums ${passed ? 'text-[#145A43]' : 'text-[#231B15]'}`}>
                      {best}% {passed ? '· Lulus' : ''}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => startTier(tierInfo.tier)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#145A43] text-white text-sm font-semibold hover:bg-[#0E4432] transition-colors cursor-pointer"
                  >
                    {best > 0 ? 'Ulang Kuiz' : 'Mula Kuiz'}
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  // Results View
  if (finished && tierMeta) {
    const correctCount = answers.filter((a) => a.chosen === a.correct).length;
    const total = tierQuestions.length;
    const score = Math.round((correctCount / total) * 100);
    const starsEarned = score >= 85 ? 3 : score >= 65 ? 2 : score >= 50 ? 1 : 0;
    const passed = score >= tierMeta.passScore;

    return (
      <section className="max-w-3xl mx-auto space-y-6">
        <div className="bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl p-6 sm:p-8 text-center space-y-5">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#145A43]/10 text-[#145A43]">
            <Award className="w-7 h-7" />
          </div>

          <div>
            <p className="text-xs font-medium text-[#6B5B4B]">{tierMeta.title}</p>
            <h2 className="font-display text-3xl font-semibold text-[#231B15] mt-1">
              {passed ? 'Tahniah! Anda Berjaya Melepasi Peringkat Ini' : 'Teruskan Usaha! Anda Boleh Cuba Lagi'}
            </h2>
          </div>

          <div className="flex items-center justify-center gap-2 py-2">
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                className={`w-8 h-8 ${
                  s <= starsEarned ? 'text-[#B47B2B] fill-[#B47B2B]' : 'text-[#DFD2B8]'
                }`}
              />
            ))}
          </div>

          <div className="grid grid-cols-3 gap-4 max-w-md mx-auto pt-4 border-t border-[#DFD2B8]">
            <div>
              <p className="text-xs text-[#6B5B4B]">Markah</p>
              <p className="font-display text-2xl font-semibold text-[#145A43] tabular-nums">{score}%</p>
            </div>
            <div>
              <p className="text-xs text-[#6B5B4B]">Jawapan Betul</p>
              <p className="font-display text-2xl font-semibold text-[#231B15] tabular-nums">
                {correctCount}/{total}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6B5B4B]">Bintang Diraih</p>
              <p className="font-display text-2xl font-semibold text-[#B47B2B] tabular-nums">+{starsEarned}</p>
            </div>
          </div>

          <p className="text-xs text-[#6B5B4B]">
            {saving
              ? 'Sedang menyimpan rekod kuiz...'
              : activeProfile
                ? `Keputusan disimpan untuk ${activeProfile.nama} (${activeProfile.kelas}).`
                : 'Log masuk atau daftar profil Nama & Kelas untuk merekodkan markah ke Panel Guru.'}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => startTier(activeTier)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#DFD2B8] bg-[#FBF7EE] text-xs font-semibold text-[#231B15] hover:bg-[#F4EDE0] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Cuba Semula Peringkat Ini
            </button>
            <button
              type="button"
              onClick={() => setActiveTier(null)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#145A43] text-white text-xs font-semibold hover:bg-[#0E4432] transition-colors cursor-pointer"
            >
              Kembali ke Pilihan Peringkat
            </button>
          </div>
        </div>

        {/* Review List */}
        <div className="bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-lg font-semibold text-[#231B15]">Semakan Jawapan</h3>
          <div className="divide-y divide-[#DFD2B8]/70">
            {tierQuestions.map((q, idx) => {
              const ans = answers[idx];
              const isOk = ans?.chosen === q.correctIndex;
              return (
                <div key={q.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                  <div className="flex items-start gap-2.5">
                    {isOk ? (
                      <CheckCircle2 className="w-4 h-4 text-[#145A43] shrink-0 mt-1" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#9F2B2B] shrink-0 mt-1" />
                    )}
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-[#231B15]">
                        {idx + 1}. {q.promptMs}
                      </p>
                      <p className="text-xs text-[#6B5B4B]">
                        Jawapan tepat:{' '}
                        <span className="font-semibold text-[#145A43] font-jawi text-base">
                          {q.options[q.correctIndex]}
                        </span>
                        {' · '}
                        {q.explanationMs}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  // Active Question View
  if (!currentQuestion || !tierMeta) return null;

  const isAnswered = selectedOption !== null;
  const isCorrect = selectedOption === currentQuestion.correctIndex;

  return (
    <section className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#6B5B4B]">{tierMeta.title}</p>
          <p className="text-sm font-semibold text-[#145A43] tabular-nums mt-0.5">
            Soalan {questionIndex + 1} daripada {tierQuestions.length}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTier(null)}
          className="px-3.5 py-2 rounded-xl border border-[#DFD2B8] bg-[#FFFDF8] text-xs font-medium text-[#6B5B4B] hover:text-[#231B15] cursor-pointer"
        >
          Keluar Kuiz
        </button>
      </div>

      {/* Progress bar */}
      <div className="w-full h-2 rounded-full bg-[#E2D5BE] overflow-hidden">
        <div
          className="h-full bg-[#145A43] transition-all duration-300"
          style={{ width: `${((questionIndex + (isAnswered ? 1 : 0)) / tierQuestions.length) * 100}%` }}
        />
      </div>

      <div className="bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <h3 className="font-display text-xl sm:text-2xl font-semibold text-[#231B15] leading-snug">
            {currentQuestion.promptMs}
          </h3>
          {currentQuestion.audioText && (
            <button
              type="button"
              onClick={() => speakJawi(currentQuestion.audioText || '', { lang: 'ms-MY', rateMode, muted })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F4EDE0] text-xs font-semibold text-[#231B15] hover:bg-[#E2D5BE] transition-colors shrink-0 cursor-pointer"
            >
              <Volume2 className="w-4 h-4 text-[#145A43]" />
              Dengar
            </button>
          )}
        </div>

        {currentQuestion.jawiDisplay && (
          <div className="py-5 px-4 rounded-xl bg-[#FBF7EE] border border-[#DFD2B8] text-center">
            <span className="font-jawi text-5xl sm:text-6xl text-[#145A43]" dir="rtl" lang="ms-Arab">
              {currentQuestion.jawiDisplay}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {currentQuestion.options.map((opt, idx) => {
            const rtlOpt = hasArabicScript(opt);
            const isSelected = selectedOption === idx;
            const isRightOption = idx === currentQuestion.correctIndex;

            let cardClasses = 'bg-[#FBF7EE] border-[#DFD2B8] text-[#231B15] hover:bg-[#F4EDE0]';
            if (isAnswered) {
              if (isRightOption) {
                cardClasses = 'bg-[#145A43]/10 border-[#145A43] text-[#145A43]';
              } else if (isSelected) {
                cardClasses = 'bg-[#9F2B2B]/10 border-[#9F2B2B] text-[#9F2B2B]';
              } else {
                cardClasses = 'bg-[#FBF7EE]/60 border-[#DFD2B8]/70 text-[#6B5B4B] opacity-70';
              }
            }

            return (
              <button
                key={`${currentQuestion.id}-opt-${idx}`}
                type="button"
                disabled={isAnswered}
                onClick={() => handleChooseOption(idx)}
                className={`p-4 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 min-h-[68px] cursor-pointer disabled:cursor-default ${cardClasses}`}
              >
                <span className="text-xs font-semibold text-[#6B5B4B] shrink-0">
                  {String.fromCharCode(65 + idx)}.
                </span>
                <span
                  dir={rtlOpt ? 'rtl' : 'ltr'}
                  className={`flex-1 ${
                    rtlOpt && opt.length < 18
                      ? 'font-jawi text-3xl text-center'
                      : 'text-sm font-medium'
                  }`}
                >
                  {opt}
                </span>
                {isAnswered && isRightOption && <CheckCircle2 className="w-5 h-5 text-[#145A43] shrink-0" />}
                {isAnswered && isSelected && !isRightOption && <XCircle className="w-5 h-5 text-[#9F2B2B] shrink-0" />}
              </button>
            );
          })}
        </div>

        {isAnswered && (
          <div className="pt-4 border-t border-[#DFD2B8] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className={`text-sm font-semibold ${isCorrect ? 'text-[#145A43]' : 'text-[#9F2B2B]'}`}>
                {isCorrect ? 'Jawapan Tepat!' : 'Jawapan Kurang Tepat'}
              </p>
              <p className="text-xs text-[#6B5B4B] leading-relaxed">{currentQuestion.explanationMs}</p>
            </div>

            <button
              type="button"
              onClick={() => void handleNextQuestion()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#145A43] text-white text-xs font-semibold hover:bg-[#0E4432] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {questionIndex < tierQuestions.length - 1 ? 'Soalan Seterusnya' : 'Lihat Keputusan'}
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
