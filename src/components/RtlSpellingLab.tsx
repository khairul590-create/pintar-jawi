import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Delete, HelpCircle, RotateCcw, Volume2, XCircle } from 'lucide-react';
import { SPELLING_CHALLENGES } from '../data/jawiCurriculum';
import { AudioRate, playFeedbackTone, speakJawi } from '../utils/jawiAudio';

interface RtlSpellingLabProps {
  rateMode: AudioRate;
  muted: boolean;
  persistedCompletedIds?: string[];
  onWordCompleted?: (challengeId: string) => void;
}

const DISTRACTOR_POOL = ['ا', 'ب', 'ت', 'ج', 'چ', 'د', 'ر', 'س', 'ڠ', 'ڤ', 'ق', 'ك', 'ݢ', 'ل', 'م', 'ن', 'و', 'ه', 'ي', 'ڽ'];

export const RtlSpellingLab: React.FC<RtlSpellingLabProps> = ({
  rateMode,
  muted,
  persistedCompletedIds = [],
  onWordCompleted,
}) => {
  const [challengeIdx, setChallengeIdx] = useState(0);
  const [selectedLetters, setSelectedLetters] = useState<string[]>([]);
  const [showHint, setShowHint] = useState(false);
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [localCompletedIds, setLocalCompletedIds] = useState<string[]>([]);

  const completedIds = useMemo(
    () => Array.from(new Set([...persistedCompletedIds, ...localCompletedIds])),
    [persistedCompletedIds, localCompletedIds],
  );

  const challenge = SPELLING_CHALLENGES[challengeIdx];

  // Deterministic shuffled letter bank containing required letters + 4 helpful distractors
  const letterBank = useMemo(() => {
    const uniqueRequired = Array.from(new Set(challenge.letters));
    const extras: string[] = [];
    for (let i = 0; i < DISTRACTOR_POOL.length && extras.length < 4; i++) {
      const idx = (challengeIdx * 3 + i) % DISTRACTOR_POOL.length;
      const cand = DISTRACTOR_POOL[idx];
      if (!uniqueRequired.includes(cand) && !extras.includes(cand)) {
        extras.push(cand);
      }
    }
    const combined = [...uniqueRequired, ...extras];
    // Deterministic sort based on challenge index & char code
    return combined.sort((a, b) => {
      const ha = (a.charCodeAt(0) * (challengeIdx + 5)) % 97;
      const hb = (b.charCodeAt(0) * (challengeIdx + 5)) % 97;
      return ha - hb;
    });
  }, [challenge, challengeIdx]);

  const joinedAttempt = selectedLetters.join('');

  const handleAddLetter = (char: string) => {
    if (selectedLetters.length >= challenge.letters.length + 2) return;
    playFeedbackTone('click', muted);
    setSelectedLetters((prev) => [...prev, char]);
    setStatus('idle');
  };

  const handleBackspace = () => {
    if (selectedLetters.length === 0) return;
    playFeedbackTone('click', muted);
    setSelectedLetters((prev) => prev.slice(0, -1));
    setStatus('idle');
  };

  const handleReset = () => {
    playFeedbackTone('click', muted);
    setSelectedLetters([]);
    setStatus('idle');
  };

  const handleCheck = () => {
    const isCorrect = joinedAttempt === challenge.jawi;
    if (isCorrect) {
      setStatus('correct');
      playFeedbackTone('success', muted);
      if (!completedIds.includes(challenge.id)) {
        setLocalCompletedIds((prev) => [...prev, challenge.id]);
        onWordCompleted?.(challenge.id);
      }
      speakJawi(`Syabas! Ejaan Jawi bagi ${challenge.rumi} adalah tepat.`, {
        lang: 'ms-MY',
        rateMode,
        muted,
      });
    } else {
      setStatus('wrong');
      playFeedbackTone('error', muted);
    }
  };

  const handleSelectChallenge = (idx: number) => {
    setChallengeIdx(idx);
    setSelectedLetters([]);
    setShowHint(false);
    setStatus('idle');
  };

  return (
    <section aria-labelledby="ejaan-heading" className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#6B5B4B]">
            Latihan Menulis Jawi · Susunan Kanan ke Kiri (RTL)
          </p>
          <h2 id="ejaan-heading" className="font-display text-2xl sm:text-3xl font-semibold text-[#231B15] mt-1">
            Makmal Ejaan Kanan-ke-Kiri
          </h2>
        </div>

        <p className="text-xs font-medium text-[#145A43] tabular-nums">
          Selesai: {completedIds.length} / {SPELLING_CHALLENGES.length} perkataan
        </p>
      </div>

      {/* Challenge Selector Strip */}
      <div className="flex flex-wrap gap-2">
        {SPELLING_CHALLENGES.map((item, idx) => {
          const isCurrent = idx === challengeIdx;
          const isDone = completedIds.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectChallenge(idx)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                isCurrent
                  ? 'bg-[#145A43] border-[#145A43] text-white'
                  : isDone
                    ? 'bg-[#145A43]/8 border-[#145A43]/30 text-[#145A43]'
                    : 'bg-[#FFFDF8] border-[#DFD2B8] text-[#231B15] hover:bg-[#F4EDE0]'
              }`}
            >
              {isDone && !isCurrent && <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{item.rumi}</span>
            </button>
          );
        })}
      </div>

      {/* Main Spelling Stage */}
      <div className="bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#DFD2B8]">
          <div>
            <p className="text-xs text-[#6B5B4B]">
              {challenge.topic} · Pecahan Suku Kata: <span className="font-jawi text-base text-[#231B15]" dir="rtl">{challenge.syllables}</span>
            </p>
            <div className="flex items-center gap-3 mt-1">
              <h3 className="font-display text-3xl font-semibold text-[#231B15]">
                Eja: “{challenge.rumi}”
              </h3>
              <button
                type="button"
                onClick={() => speakJawi(challenge.rumi, { lang: 'ms-MY', rateMode, muted })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4EDE0] text-xs font-medium text-[#231B15] hover:bg-[#E2D5BE] transition-colors cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#145A43]" />
                Dengar
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowHint((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DFD2B8] bg-[#FBF7EE] text-xs font-medium text-[#231B15] hover:bg-[#F4EDE0] transition-colors self-start sm:self-auto cursor-pointer"
          >
            <HelpCircle className="w-4 h-4 text-[#B47B2B]" />
            {showHint ? 'Tutup Panduan' : 'Lihat Panduan'}
          </button>
        </div>

        {showHint && (
          <div className="p-4 rounded-xl bg-[#F4EDE0]/70 border border-[#DFD2B8] text-xs text-[#231B15] leading-relaxed">
            <strong>Panduan Ejaan:</strong> {challenge.hint}
          </div>
        )}

        {/* Right-to-Left Construction Tray */}
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-[#6B5B4B]">
            <span>Susun huruf bermula dari kanan ke kiri ({challenge.letters.length} huruf diperlukan)</span>
            <span className="inline-flex items-center gap-1 font-medium text-[#145A43]">
              <ArrowLeft className="w-3.5 h-3.5" />
              Arah Tulisan Jawi
            </span>
          </div>

          <div
            dir="rtl"
            className="flex flex-wrap items-center justify-center gap-2.5 p-5 rounded-xl bg-[#FBF7EE] border border-[#DFD2B8] min-h-[96px]"
          >
            {Array.from({ length: Math.max(challenge.letters.length, selectedLetters.length) }).map((_, i) => {
              const ch = selectedLetters[i];
              return (
                <div
                  key={i}
                  className={`w-14 h-16 rounded-xl border flex flex-col items-center justify-center transition-colors ${
                    ch
                      ? 'bg-[#FFFDF8] border-[#145A43] text-[#145A43] shadow-xs'
                      : 'bg-[#F4EDE0]/40 border-dashed border-[#DFD2B8] text-[#6B5B4B]'
                  }`}
                >
                  <span className="font-jawi text-3xl leading-none" lang="ms-Arab">
                    {ch || ''}
                  </span>
                  <span className="text-[10px] text-[#6B5B4B] mt-1 tabular-nums">
                    {i + 1}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Live Joined Connection Preview */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-xl bg-[#F4EDE0]/60 border border-[#DFD2B8]">
            <span className="text-xs font-medium text-[#6B5B4B]">
              Pratonton Sambungan Sebenar (Kanan ke Kiri):
            </span>
            <div dir="rtl" className="font-jawi text-4xl sm:text-5xl text-[#231B15] min-h-[52px]" lang="ms-Arab">
              {joinedAttempt || '—'}
            </div>
          </div>
        </div>

        {/* Letter Bank Keyboard */}
        <div>
          <p className="text-xs font-medium text-[#6B5B4B] mb-2.5">
            Papan Huruf Pilihan (Ketik untuk menambah huruf di sebelah kiri)
          </p>
          <div dir="rtl" className="flex flex-wrap gap-2.5">
            {letterBank.map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => handleAddLetter(ch)}
                className="w-13 h-13 rounded-xl bg-[#FBF7EE] border border-[#DFD2B8] hover:border-[#145A43] hover:bg-[#145A43]/8 font-jawi text-2xl text-[#231B15] transition-colors cursor-pointer"
                lang="ms-Arab"
              >
                {ch}
              </button>
            ))}
          </div>
        </div>

        {/* Status Feedback */}
        {status === 'correct' && (
          <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#145A43]/10 border border-[#145A43]/30 text-[#145A43]">
            <div className="flex items-center gap-2.5 text-sm font-medium">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>
                Tepat sekali! Ejaan Jawi bagi <strong>{challenge.rumi}</strong> ialah{' '}
                <span className="font-jawi text-2xl mx-1" dir="rtl">{challenge.jawi}</span>.
              </span>
            </div>
            {challengeIdx < SPELLING_CHALLENGES.length - 1 && (
              <button
                type="button"
                onClick={() => handleSelectChallenge(challengeIdx + 1)}
                className="px-4 py-2 rounded-xl bg-[#145A43] text-white text-xs font-semibold hover:bg-[#0E4432] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Perkataan Seterusnya
              </button>
            )}
          </div>
        )}

        {status === 'wrong' && (
          <div className="flex items-center gap-2.5 p-4 rounded-xl bg-[#9F2B2B]/8 border border-[#9F2B2B]/25 text-[#9F2B2B] text-sm font-medium">
            <XCircle className="w-5 h-5 shrink-0" />
            <span>
              Belum tepat lagi. Semak susunan huruf dari kanan ke kiri atau buka panduan ejaan.
            </span>
          </div>
        )}

        {/* Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#DFD2B8]">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleBackspace}
              disabled={selectedLetters.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#DFD2B8] bg-[#FFFDF8] text-xs font-semibold text-[#231B15] hover:bg-[#F4EDE0] disabled:opacity-45 cursor-pointer"
            >
              <Delete className="w-4 h-4" />
              Padam Satu
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={selectedLetters.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#DFD2B8] bg-[#FFFDF8] text-xs font-semibold text-[#6B5B4B] hover:bg-[#F4EDE0] disabled:opacity-45 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Kosongkan
            </button>
          </div>

          <button
            type="button"
            onClick={handleCheck}
            disabled={selectedLetters.length === 0}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#145A43] text-white text-sm font-semibold hover:bg-[#0E4432] transition-colors disabled:opacity-45 cursor-pointer"
          >
            Semak Ejaan
          </button>
        </div>
      </div>
    </section>
  );
};
