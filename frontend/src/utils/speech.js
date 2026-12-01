import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import { TICKET_TYPES } from './ticketRules';

let webAudioCtx = null;

function playWebChime(isLastCall = false) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!webAudioCtx) webAudioCtx = new Ctx();
    if (webAudioCtx.state === 'suspended') webAudioCtx.resume().catch(() => {});

    const now = webAudioCtx.currentTime;
    const notes = isLastCall ? [659.25, 880, 659.25] : [587.33, 880];
    notes.forEach((freq, idx) => {
      const osc = webAudioCtx.createOscillator();
      const gain = webAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.19);
      gain.gain.setValueAtTime(0.001, now + idx * 0.19);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.19 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.19 + 0.35);
      osc.connect(gain);
      gain.connect(webAudioCtx.destination);
      osc.start(now + idx * 0.19);
      osc.stop(now + idx * 0.19 + 0.38);
    });
  } catch {
    // Fallback silencioso
  }
}

function spellSequence(seqNumber) {
  const padded = String(seqNumber).padStart(3, '0');
  const map = {
    '0': 'zero',
    '1': 'um',
    '2': 'dois',
    '3': 'três',
    '4': 'quatro',
    '5': 'cinco',
    '6': 'seis',
    '7': 'sete',
    '8': 'oito',
    '9': 'nove',
  };
  return padded
    .split('')
    .map((d) => map[d] || d)
    .join(', ');
}

/**
 * Anuncia por voz a chamada da senha via expo-speech (Android, iOS e Web):
 * - Prioridade, sequencial da senha e guichê.
 * - No "Chamar Novamente", precede com "Última chamada.".
 */
export function announceTicketCall(ticket, { isLastCall = false, muted = false } = {}) {
  if (muted || !ticket) return;

  playWebChime(isLastCall);

  const meta = TICKET_TYPES[ticket.type];
  const seqText = spellSequence(ticket.sequence);
  const deskText = String(ticket.deskNumber || 1).padStart(2, '0');
  const prefix = isLastCall ? 'Última chamada. ' : '';
  const phrase = `${prefix}${meta?.speechName || 'Senha'}, número ${seqText}, comparecer ao guichê ${deskText}.`;

  try {
    Speech.stop();
    const delay = Platform.OS === 'web' ? (isLastCall ? 520 : 360) : 80;
    setTimeout(() => {
      Speech.speak(phrase, {
        language: 'pt-BR',
        rate: 0.95,
        pitch: 1.0,
      });
    }, delay);
  } catch {
    // Fallback silencioso
  }
}
