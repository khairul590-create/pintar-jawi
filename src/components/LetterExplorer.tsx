import React, { useMemo, useState } from 'react';
import { CheckCircle2, Info, Volume2 } from 'lucide-react';
import { JAWI_LETTERS, JawiLetter } from '../data/jawiCurriculum';
import { AudioRate, playFeedbackTone, speakJawi } from '../utils/jawiAudio';

interface LetterExplorerProps {
  rateMode: AudioRate;
  muted: boolean;
  initialExploredCount?: number;
  onLetterExplored?: (exploredCount: number) => void;
}

type LetterFilter = 'all' | 'jawi_khas' | 'vokal' | 'non_joining';

export const LetterExplorer: React.FC<LetterExplorerProps> = ({
  rateMode,
  muted,
  initialExploredCount = 0,
  onLetterExplored,
}) => {
  const [filter, setFilter] = useState<LetterFilter>('all');
  const [selected, setSelected] = useState<JawiLetter>(JAWI_LETTERS[6]); // Start on Ca (چ)
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [exploredIds, setExploredIds] = useState<string[]>([JAWI_LETTERS[6].id]);

  const filteredLetters = useMemo(() => {
    if (filter === 'jawi_khas') return JAWI_LETTERS.filter((l) => l.category === 'jawi_khas');
    if (filter === 'vokal') return JAWI_LETTERS.filter((l) => l.category === 'vokal');
    if (filter === 'non_joining') return JAWI_LETTERS.filter((l) => !l.canJoinAfter);
    return JAWI_LETTERS;
  }, [filter]);

  const handleSelectLetter = (letter: JawiLetter) => {
    setSelected(letter);
    playFeedbackTone('click', muted);
    if (!exploredIds.includes(letter.id)) {
      const next = [...exploredIds, letter.id];
      setExploredIds(next);
      onLetterExplored?.(Math.max(initialExploredCount, next.length));
    }
    speakJawi(letter.audioPhrase, {
      lang: 'ms-MY',
      rateMode,
      muted,
      onStart: () => setSpeakingId(letter.id),
      onEnd: () => setSpeakingId(null),
    });
  };

  const handlePlayExampleWord = () => {
    speakJawi(`${selected.exampleWord.rumi}. ${selected.exampleWord.meaning}`, {
      lang: 'ms-MY',
      rateMode,
      muted,
      onStart: () => setSpeakingId(`${selected.id}-word`),
      onEnd: () => setSpeakingId(null),
    });
  };

  return (
    <section aria-labelledby="huruf-heading" className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#6B5B4B]">
            Unit Asas KSSR Tahun 4 · 37 Huruf Jawi Piawai
          </p>
          <h2 id="huruf-heading" className="font-display text-2xl sm:text-3xl font-semibold text-[#231B15] mt-1">
            Mengenal Huruf & Sebutan Audio
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F4EDE0] border border-[#DFD2B8] rounded-xl">
          {[
            { id: 'all' as const, label: 'Semua (37)' },
            { id: 'jawi_khas' as const, label: 'Huruf Khas Jawi (6)' },
            { id: 'vokal' as const, label: 'Vokal (4)' },
            { id: 'non_joining' as const, label: 'Tidak Sambung (10)' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#FFFDF8] text-[#145A43] shadow-xs'
                  : 'text-[#6B5B4B] hover:text-[#231B15]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Main Grid of Jawi Letters (Right-to-Left reading grid) */}
        <div className="lg:col-span-7 bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#DFD2B8]/70">
            <span className="text-xs font-medium text-[#6B5B4B]">
              Ketik mana-mana huruf untuk mendengar sebutan audio
            </span>
            <span className="text-xs font-medium text-[#145A43] tabular-nums">
              {filteredLetters.length} huruf dipaparkan
            </span>
          </div>

          <div
            dir="rtl"
            className="grid grid-cols-4 sm:grid-cols-6 gap-2.5"
          >
            {filteredLetters.map((letter) => {
              const isSelected = selected.id === letter.id;
              return (
                <button
                  key={letter.id}
                  type="button"
                  onClick={() => handleSelectLetter(letter)}
                  className={`group flex flex-col items-center justify-center py-3 px-2 rounded-xl border transition-all cursor-pointer min-h-[82px] ${
                    isSelected
                      ? 'bg-[#145A43] border-[#145A43] text-white shadow-sm'
                      : 'bg-[#FBF7EE] border-[#DFD2B8] text-[#231B15] hover:bg-[#F4EDE0] hover:border-[#B47B2B]/60'
                  }`}
                >
                  <span
                    className="font-jawi text-3xl leading-none mb-1.5"
                    lang="ms-Arab"
                  >
                    {letter.char}
                  </span>
                  <span
                    className={`text-[11px] font-medium truncate max-w-full ${
                      isSelected ? 'text-white/90' : 'text-[#6B5B4B]'
                    }`}
                  >
                    {letter.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Detail Manuscript Folio */}
        <div className="lg:col-span-5 bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl p-6 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs text-[#6B5B4B]">
                {selected.category === 'jawi_khas'
                  ? 'Huruf Khas Jawi Melayu'
                  : selected.category === 'vokal'
                    ? 'Huruf Vokal Jawi'
                    : 'Huruf Konsonan Jawi'}
                {' · '}
                Bunyi: <strong className="text-[#231B15]">{selected.rumiSound}</strong>
              </p>
              <h3 className="font-display text-2xl font-semibold text-[#231B15] mt-1">
                Huruf {selected.name}
              </h3>
            </div>

            <button
              type="button"
              onClick={() => handleSelectLetter(selected)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#145A43] text-white text-xs font-semibold hover:bg-[#0E4432] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Volume2 className={`w-4 h-4 ${speakingId === selected.id ? 'animate-pulse' : ''}`} />
              {speakingId === selected.id ? 'Sedang Menyebut...' : 'Dengar Sebutan'}
            </button>
          </div>

          {/* Giant Display Stage */}
          <div className="flex items-center justify-center py-6 rounded-xl bg-[#FBF7EE] border border-[#DFD2B8]">
            <span
              className="font-jawi text-8xl text-[#145A43] select-none"
              dir="rtl"
              lang="ms-Arab"
            >
              {selected.char}
            </span>
          </div>

          {/* Positional Shapes */}
          <div>
            <p className="text-xs font-semibold text-[#231B15] mb-2.5">
              Kedudukan Bentuk Huruf (Kanan ke Kiri)
            </p>
            <div dir="rtl" className="grid grid-cols-4 gap-2">
              {[
                { label: 'Tunggal', glyph: selected.forms.isolated },
                { label: 'Awal', glyph: selected.forms.initial },
                { label: 'Tengah', glyph: selected.forms.medial },
                { label: 'Akhir', glyph: selected.forms.final },
              ].map((form) => (
                <div
                  key={form.label}
                  className="flex flex-col items-center justify-center py-3 px-2 rounded-xl bg-[#FBF7EE] border border-[#DFD2B8]"
                >
                  <span className="font-jawi text-3xl text-[#231B15]" lang="ms-Arab">
                    {form.glyph}
                  </span>
                  <span className="text-[11px] text-[#6B5B4B] mt-1">{form.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Joining Rule Indicator (Dual-coded icon + text) */}
          <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[#231B15] pt-2 border-t border-[#DFD2B8]/70">
            {selected.canJoinAfter ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#145A43] shrink-0 mt-0.5" />
                <span>
                  <strong>Boleh bersambung:</strong> Huruf {selected.name} boleh bersambung dengan huruf sebelum dan selepasnya.
                </span>
              </>
            ) : (
              <>
                <Info className="w-4 h-4 text-[#B47B2B] shrink-0 mt-0.5" />
                <span>
                  <strong>Tidak sambung selepasnya:</strong> Huruf {selected.name} hanya bersambung dengan huruf sebelumnya, tetapi terpisah daripada huruf selepasnya.
                </span>
              </>
            )}
          </div>

          {/* Example Word Card */}
          <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#F4EDE0]/70 border border-[#DFD2B8]">
            <div>
              <p className="text-xs text-[#6B5B4B]">Contoh Perkataan KSSR</p>
              <p className="text-base font-semibold text-[#231B15] mt-0.5">
                {selected.exampleWord.rumi}{' '}
                <span className="text-xs font-normal text-[#6B5B4B]">
                  — {selected.exampleWord.meaning}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={handlePlayExampleWord}
              className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-[#FFFDF8] border border-[#DFD2B8] hover:border-[#145A43] transition-colors cursor-pointer shrink-0"
              title="Dengar contoh perkataan"
            >
              <span className="font-jawi text-2xl text-[#145A43]" dir="rtl" lang="ms-Arab">
                {selected.exampleWord.jawi}
              </span>
              <Volume2 className={`w-4 h-4 text-[#6B5B4B] ${speakingId === `${selected.id}-word` ? 'text-[#145A43]' : ''}`} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
