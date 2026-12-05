export type AudioRate = 'slow' | 'normal';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function playFeedbackTone(type: 'success' | 'error' | 'click' | 'flip', muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'click') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.05);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now);
      osc.stop(now + 0.065);
    } else if (type === 'flip') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.09);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (type === 'success') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.setValueAtTime(659.25, now + 0.08); // E5
      osc.frequency.setValueAtTime(783.99, now + 0.16); // G5
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.start(now);
      osc.stop(now + 0.35);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.18);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.21);
    }
  } catch {
    // Ignore audio context restriction errors
  }
}

export interface SpeakOptions {
  lang?: 'ms-MY' | 'ar-SA';
  rateMode?: AudioRate;
  muted?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function speakJawi(text: string, options: SpeakOptions = {}): void {
  const {
    lang = 'ms-MY',
    rateMode = 'normal',
    muted = false,
    onStart,
    onEnd,
  } = options;

  if (muted) {
    onEnd?.();
    return;
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    playFeedbackTone('click', muted);
    onStart?.();
    globalThis.setTimeout(() => onEnd?.(), 600);
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();

    if (lang === 'ar-SA') {
      const arVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
      if (arVoice) utterance.voice = arVoice;
      utterance.lang = arVoice?.lang || 'ar-SA';
    } else {
      const msVoice =
        voices.find((v) => v.lang.toLowerCase() === 'ms-my') ||
        voices.find((v) => v.lang.toLowerCase().startsWith('ms')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('id'));
      if (msVoice) utterance.voice = msVoice;
      utterance.lang = msVoice?.lang || 'ms-MY';
    }

    utterance.rate = rateMode === 'slow' ? 0.72 : 0.96;
    utterance.pitch = 1.02;

    let finished = false;
    const finish = () => {
      if (!finished) {
        finished = true;
        onEnd?.();
      }
    };

    utterance.onstart = () => {
      onStart?.();
    };
    utterance.onend = finish;
    utterance.onerror = finish;

    onStart?.();
    window.speechSynthesis.speak(utterance);

    // Safety fallback timer in case browser speech engine stalls silently
    window.setTimeout(finish, Math.max(2200, text.length * 140));
  } catch {
    playFeedbackTone('click', muted);
    onEnd?.();
  }
}
