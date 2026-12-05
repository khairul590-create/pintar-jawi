import React, { useMemo, useState } from 'react';
import { BookOpen, Info, RotateCcw, Volume2 } from 'lucide-react';
import {
  CLOSING_CONSONANTS,
  NON_JOINING_AFTER,
  SYLLABLE_CONSONANTS,
  SYLLABLE_REAL_WORDS,
  SYLLABLE_VOWELS,
} from '../data/jawiCurriculum';
import { AudioRate, playFeedbackTone, speakJawi } from '../utils/jawiAudio';

interface SyllableBuilderProps {
  rateMode: AudioRate;
  muted: boolean;
  onSyllableBuilt?: () => void;
}

export const SyllableBuilder: React.FC<SyllableBuilderProps> = ({
  rateMode,
  muted,
  onSyllableBuilt,
}) => {
  const [consonant, setConsonant] = useState(SYLLABLE_CONSONANTS[0]); // Ba
  const [vowel, setVowel] = useState(SYLLABLE_VOWELS[0]); // Alif
  const [closing, setClosing] = useState(CLOSING_CONSONANTS[0]); // Open
  const [speaking, setSpeaking] = useState(false);

  const built = useMemo(() => {
    const letters = [consonant.char, vowel.char, closing.char].filter(Boolean);
    const joinedJawi = letters.join('');
    const isClosed = Boolean(closing.char);

    let rumiGuess = '';
    if (vowel.id === 'none') {
      rumiGuess = isClosed ? `${consonant.rumi}a${closing.rumi}` : `${consonant.rumi}e`;
    } else {
      rumiGuess = `${consonant.rumi}${vowel.rumi}${closing.rumi}`;
    }

    const matchedWord = SYLLABLE_REAL_WORDS[joinedJawi];
    const displayRumi = matchedWord ? matchedWord.rumi : rumiGuess;
    const syllableType = isClosed ? 'Suku Kata Tertutup (KVK)' : 'Suku Kata Terbuka (KV)';

    // Explain joining behavior
    const joinNotes: string[] = [];
    if (NON_JOINING_AFTER.has(consonant.char) && letters.length > 1) {
      joinNotes.push(`Huruf ${consonant.name} (${consonant.char}) tidak bersambung dengan huruf selepasnya.`);
    }
    if (vowel.char && NON_JOINING_AFTER.has(vowel.char) && isClosed) {
      joinNotes.push(`Huruf vokal ${vowel.label.split(' ')[0]} (${vowel.char}) tidak bersambung dengan huruf penutup ${closing.char}.`);
    }
    if (joinNotes.length === 0 && letters.length > 1) {
      joinNotes.push('Semua huruf dalam suku kata ini bersambung dengan lancar dari kanan ke kiri.');
    }

    return {
      letters,
      joinedJawi,
      displayRumi,
      syllableType,
      matchedWord,
      joinNote: joinNotes.join(' '),
    };
  }, [consonant, vowel, closing]);

  const handleSpeakSyllable = () => {
    playFeedbackTone('click', muted);
    onSyllableBuilt?.();
    const phrase = built.matchedWord
      ? `Suku kata ${built.displayRumi}. ${built.matchedWord.meaning}`
      : `Suku kata ${built.displayRumi}`;
    speakJawi(phrase, {
      lang: 'ms-MY',
      rateMode,
      muted,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  };

  const applyPreset = (cChar: string, vId: 'a' | 'i' | 'u' | 'none', closeId: string) => {
    const c = SYLLABLE_CONSONANTS.find((item) => item.char === cChar);
    const v = SYLLABLE_VOWELS.find((item) => item.id === vId);
    const cl = CLOSING_CONSONANTS.find((item) => item.id === closeId);
    if (c) setConsonant(c);
    if (v) setVowel(v);
    if (cl) setClosing(cl);
    playFeedbackTone('click', muted);
  };

  const handleReset = () => {
    setConsonant(SYLLABLE_CONSONANTS[0]);
    setVowel(SYLLABLE_VOWELS[0]);
    setClosing(CLOSING_CONSONANTS[0]);
    playFeedbackTone('click', muted);
  };

  return (
    <section aria-labelledby="sukukata-heading" className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#6B5B4B]">
            Unit 1 KSSR Tahun 4 · Suku Kata Terbuka & Tertutup
          </p>
          <h2 id="sukukata-heading" className="font-display text-2xl sm:text-3xl font-semibold text-[#231B15] mt-1">
            Pembina Suku Kata Interaktif
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#6B5B4B]">Cuba contoh:</span>
          {[
            { label: 'با (ba)', c: 'ب', v: 'a' as const, cl: 'open' },
            { label: 'چا (ca)', c: 'چ', v: 'a' as const, cl: 'open' },
            { label: 'بس (bas)', c: 'ب', v: 'none' as const, cl: 's' },
            { label: 'ڤوكوق (pok)', c: 'ڤ', v: 'u' as const, cl: 'q' },
            { label: 'كم (kam)', c: 'ك', v: 'none' as const, cl: 'm' },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => applyPreset(preset.c, preset.v, preset.cl)}
              className="px-3 py-1.5 rounded-lg bg-[#FFFDF8] border border-[#DFD2B8] text-xs font-medium text-[#231B15] hover:border-[#145A43] hover:text-[#145A43] transition-colors cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Two-Zone Sandbox: Left Stage + Right Control Deck */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Interactive Output Stage */}
        <div className="lg:col-span-5 bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl p-6 flex flex-col justify-between space-y-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#145A43]">{built.syllableType}</span>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B5B4B] hover:text-[#231B15] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Set Semula
            </button>
          </div>

          {/* Joined Syllable Display */}
          <div className="py-8 px-4 rounded-xl bg-[#FBF7EE] border border-[#DFD2B8] text-center space-y-3">
            <div className="font-jawi text-7xl sm:text-8xl text-[#145A43]" dir="rtl" lang="ms-Arab">
              {built.joinedJawi}
            </div>
            <p className="font-display text-2xl font-semibold text-[#231B15]">
              “{built.displayRumi}”
            </p>
            <button
              type="button"
              onClick={handleSpeakSyllable}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#145A43] text-white text-xs font-semibold hover:bg-[#0E4432] transition-colors cursor-pointer"
            >
              <Volume2 className={`w-4 h-4 ${speaking ? 'animate-pulse' : ''}`} />
              Dengar Sebutan Suku Kata
            </button>
          </div>

          {/* Separated Letter Breakdown (RTL) */}
          <div>
            <p className="text-xs font-medium text-[#6B5B4B] mb-2">
              Cerakinan Huruf (Kanan ke Kiri)
            </p>
            <div dir="rtl" className="flex items-center justify-center gap-3 py-3 px-4 rounded-xl bg-[#F4EDE0]/60 border border-[#DFD2B8]">
              {built.letters.map((ch, idx) => (
                <React.Fragment key={`${ch}-${idx}`}>
                  <span className="font-jawi text-3xl text-[#231B15] px-2.5 py-1 rounded-lg bg-[#FFFDF8] border border-[#DFD2B8]" lang="ms-Arab">
                    {ch}
                  </span>
                  {idx < built.letters.length - 1 && (
                    <span className="text-sm font-semibold text-[#6B5B4B]">+</span>
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Real Word Match & Rule Annotation */}
          <div className="space-y-3 pt-2 border-t border-[#DFD2B8]/70">
            {built.matchedWord && (
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#145A43]/8 border border-[#145A43]/25">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BookOpen className="w-4 h-4 text-[#145A43] shrink-0" />
                  <p className="text-xs font-medium text-[#231B15] truncate">
                    {built.matchedWord.meaning}
                  </p>
                </div>
                <span className="font-jawi text-2xl text-[#145A43] shrink-0" dir="rtl" lang="ms-Arab">
                  {built.matchedWord.jawiWord}
                </span>
              </div>
            )}

            <div className="flex items-start gap-2.5 text-xs text-[#6B5B4B] leading-relaxed">
              <Info className="w-4 h-4 text-[#B47B2B] shrink-0 mt-0.5" />
              <span>{built.joinNote}</span>
            </div>
          </div>
        </div>

        {/* Control Deck */}
        <div className="lg:col-span-7 bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl p-6 space-y-6">
          {/* Step 1: Konsonan Awal */}
          <div>
            <p className="text-sm font-semibold text-[#231B15] mb-3">
              01. Pilih Huruf Konsonan Awal
            </p>
            <div dir="rtl" className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {SYLLABLE_CONSONANTS.map((c) => {
                const active = consonant.char === c.char;
                return (
                  <button
                    key={c.char}
                    type="button"
                    onClick={() => {
                      setConsonant(c);
                      playFeedbackTone('click', muted);
                    }}
                    className={`flex flex-col items-center justify-center py-2.5 px-2 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#145A43] border-[#145A43] text-white'
                        : 'bg-[#FBF7EE] border-[#DFD2B8] text-[#231B15] hover:bg-[#F4EDE0]'
                    }`}
                  >
                    <span className="font-jawi text-2xl leading-none" lang="ms-Arab">
                      {c.char}
                    </span>
                    <span className={`text-[11px] mt-1 ${active ? 'text-white/90' : 'text-[#6B5B4B]'}`}>
                      {c.rumi}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Huruf Vokal */}
          <div className="pt-4 border-t border-[#DFD2B8]/70">
            <p className="text-sm font-semibold text-[#231B15] mb-3">
              02. Pilih Huruf Vokal Suku Kata
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {SYLLABLE_VOWELS.map((v) => {
                const active = vowel.id === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setVowel(v);
                      playFeedbackTone('click', muted);
                    }}
                    className={`flex flex-col items-center justify-center py-3 px-3 rounded-xl border text-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#145A43] border-[#145A43] text-white'
                        : 'bg-[#FBF7EE] border-[#DFD2B8] text-[#231B15] hover:bg-[#F4EDE0]'
                    }`}
                  >
                    <span className="font-jawi text-2xl leading-none mb-1.5" lang="ms-Arab">
                      {v.char || '∅'}
                    </span>
                    <span className={`text-xs font-medium ${active ? 'text-white' : 'text-[#231B15]'}`}>
                      {v.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 3: Konsonan Penutup */}
          <div className="pt-4 border-t border-[#DFD2B8]/70">
            <p className="text-sm font-semibold text-[#231B15] mb-3">
              03. Tambah Konsonan Penutup (Untuk Suku Kata Tertutup)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {CLOSING_CONSONANTS.map((cl) => {
                const active = closing.id === cl.id;
                return (
                  <button
                    key={cl.id}
                    type="button"
                    onClick={() => {
                      setClosing(cl);
                      playFeedbackTone('click', muted);
                    }}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#145A43] border-[#145A43] text-white'
                        : 'bg-[#FBF7EE] border-[#DFD2B8] text-[#231B15] hover:bg-[#F4EDE0]'
                    }`}
                  >
                    {cl.char && (
                      <span className="font-jawi text-xl leading-none" lang="ms-Arab">
                        {cl.char}
                      </span>
                    )}
                    <span className="truncate">{cl.id === 'open' ? 'Terbuka' : cl.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
