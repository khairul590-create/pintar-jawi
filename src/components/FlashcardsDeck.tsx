import React, { useMemo, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, RotateCw, Volume2 } from 'lucide-react';
import { FlashcardItem, JAWI_FLASHCARDS } from '../data/jawiCurriculum';
import { AudioRate, playFeedbackTone, speakJawi } from '../utils/jawiAudio';

interface FlashcardsDeckProps {
  rateMode: AudioRate;
  muted: boolean;
  masteredCardIds: string[];
  onToggleMastered: (cardId: string) => void;
}

type UnitFilter = 'Semua' | FlashcardItem['unit'];

export const FlashcardsDeck: React.FC<FlashcardsDeckProps> = ({
  rateMode,
  muted,
  masteredCardIds,
  onToggleMastered,
}) => {
  const [unitFilter, setUnitFilter] = useState<UnitFilter>('Semua');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  const cards = useMemo(() => {
    if (unitFilter === 'Semua') return JAWI_FLASHCARDS;
    return JAWI_FLASHCARDS.filter((c) => c.unit === unitFilter);
  }, [unitFilter]);

  const safeIndex = Math.min(currentIndex, Math.max(0, cards.length - 1));
  const card = cards[safeIndex];
  const isMastered = card ? masteredCardIds.includes(card.id) : false;

  const handleSelectUnit = (unit: UnitFilter) => {
    setUnitFilter(unit);
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  const handleFlip = () => {
    playFeedbackTone('flip', muted);
    setIsFlipped((prev) => !prev);
  };

  const handlePrev = () => {
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev - 1 + cards.length) % cards.length);
  };

  const handleNext = () => {
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev + 1) % cards.length);
  };

  const handleSpeakCard = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!card) return;
    speakJawi(`${card.rumi}. ${card.ruleNote}`, {
      lang: 'ms-MY',
      rateMode,
      muted,
    });
  };

  const masteredPercentage = Math.round((masteredCardIds.length / JAWI_FLASHCARDS.length) * 100);

  return (
    <section aria-labelledby="kadimbas-heading" className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#6B5B4B]">
            Ulangkaji Kendiri KSSR · 20 Kad Imbas Teras Tahun 4
          </p>
          <h2 id="kadimbas-heading" className="font-display text-2xl sm:text-3xl font-semibold text-[#231B15] mt-1">
            Kad Imbas Interaktif Jawi
          </h2>
        </div>

        <div className="text-left md:text-right">
          <p className="text-xs font-semibold text-[#145A43] tabular-nums">
            Penguasaan: {masteredCardIds.length} / {JAWI_FLASHCARDS.length} Kad ({masteredPercentage}%)
          </p>
          <div className="w-48 h-2 rounded-full bg-[#E2D5BE] mt-1.5 overflow-hidden">
            <div
              className="h-full bg-[#145A43] transition-all duration-300"
              style={{ width: `${masteredPercentage}%` }}
            />
          </div>
        </div>
      </div>

      {/* Unit Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F4EDE0] border border-[#DFD2B8] rounded-xl w-fit">
        {(
          [
            'Semua',
            'Huruf & Suku Kata',
            'Imbuhan Tahun 4',
            'Kata Pinjaman',
            'Rangkai Kata',
          ] as const
        ).map((unit) => (
          <button
            key={unit}
            type="button"
            onClick={() => handleSelectUnit(unit)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              unitFilter === unit
                ? 'bg-[#FFFDF8] text-[#145A43] shadow-xs'
                : 'text-[#6B5B4B] hover:text-[#231B15]'
            }`}
          >
            {unit}
          </button>
        ))}
      </div>

      {card && (
        <div className="max-w-3xl mx-auto space-y-5">
          {/* 3D Flip Card */}
          <div
            className="perspective-1000 cursor-pointer"
            onClick={handleFlip}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleFlip();
              }
            }}
            aria-label={`Kad imbas ${card.rumi}. Ketik untuk menterbalikkan kad.`}
          >
            <div
              className={`relative w-full min-h-[340px] transition-transform duration-500 transform-style-3d ${
                isFlipped ? 'rotate-y-180' : ''
              }`}
            >
              {/* Front Face */}
              <div className="absolute inset-0 backface-hidden bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl p-6 sm:p-8 flex flex-col justify-between shadow-sm">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs text-[#6B5B4B]">
                    {card.unit} · Kad {safeIndex + 1} daripada {cards.length}
                  </span>
                  <span className="text-xs font-medium text-[#145A43]">
                    {isMastered ? 'Sudah Dikuasai' : 'Ketik kad untuk lihat maksud'}
                  </span>
                </div>

                <div className="flex flex-col items-center justify-center py-6">
                  <div
                    className="font-jawi text-6xl sm:text-7xl text-[#145A43] text-center"
                    dir="rtl"
                    lang="ms-Arab"
                  >
                    {card.jawi}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-[#DFD2B8]/70">
                  <button
                    type="button"
                    onClick={handleSpeakCard}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F4EDE0] text-xs font-semibold text-[#231B15] hover:bg-[#E2D5BE] transition-colors cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4 text-[#145A43]" />
                    Dengar Sebutan
                  </button>

                  <span className="inline-flex items-center gap-1.5 text-xs text-[#6B5B4B]">
                    <RotateCw className="w-3.5 h-3.5" />
                    Terbalikkan Kad
                  </span>
                </div>
              </div>

              {/* Back Face */}
              <div className="absolute inset-0 backface-hidden rotate-y-180 bg-[#FBF7EE] border border-[#DFD2B8] rounded-2xl p-6 sm:p-8 flex flex-col justify-between shadow-sm">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs text-[#6B5B4B]">{card.unit}</span>
                  <span className="font-jawi text-2xl text-[#145A43]" dir="rtl" lang="ms-Arab">
                    {card.jawi}
                  </span>
                </div>

                <div className="space-y-4 my-auto py-4">
                  <div>
                    <p className="text-xs text-[#6B5B4B]">Bacaan Rumi</p>
                    <h3 className="font-display text-3xl font-semibold text-[#231B15]">
                      {card.rumi}
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#DFD2B8]">
                    <div>
                      <p className="text-xs text-[#6B5B4B] mb-1">Pecahan Ejaan</p>
                      <p className="font-jawi text-xl text-[#231B15]" dir="rtl" lang="ms-Arab">
                        {card.breakdown}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#6B5B4B] mb-1">Nota Hukum KSSR</p>
                      <p className="text-xs text-[#231B15] leading-relaxed">{card.ruleNote}</p>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#FFFDF8] border border-[#DFD2B8] text-xs text-[#231B15]">
                    <span className="text-[#6B5B4B] mr-1.5">Contoh Ayat:</span>
                    {card.exampleSentence}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[#DFD2B8]/70">
                  <button
                    type="button"
                    onClick={handleSpeakCard}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FFFDF8] border border-[#DFD2B8] text-xs font-semibold text-[#231B15] hover:bg-[#F4EDE0] transition-colors cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4 text-[#145A43]" />
                    Sebut Semula
                  </button>

                  <span className="inline-flex items-center gap-1.5 text-xs text-[#6B5B4B]">
                    <RotateCw className="w-3.5 h-3.5" />
                    Kembali ke Jawi
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Card Controls & Mastery Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrev}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#DFD2B8] bg-[#FFFDF8] text-xs font-semibold text-[#231B15] hover:bg-[#F4EDE0] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Sebelum
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#DFD2B8] bg-[#FFFDF8] text-xs font-semibold text-[#231B15] hover:bg-[#F4EDE0] transition-colors cursor-pointer"
              >
                Seterusnya
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => onToggleMastered(card.id)}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                isMastered
                  ? 'bg-[#145A43] text-white hover:bg-[#0E4432]'
                  : 'bg-[#FFFDF8] border border-[#145A43] text-[#145A43] hover:bg-[#145A43]/8'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {isMastered ? 'Sudah Dikuasai (Ketik untuk batal)' : 'Tandakan Sudah Kuasai'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
