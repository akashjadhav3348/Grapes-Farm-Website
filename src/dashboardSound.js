const preference = 'aishwary-dashboard-sound';
const tunes = {
  save: [523, 659, 784],
  edit: [440, 660],
  delete: [440, 294],
  warning: [494, 392, 494],
  netlify: [392, 523, 659, 880],
  info: [523],
  upload: [659, 988],
};
const voices = { trash: 'oh-no', delete: 'oh-no', upload: 'oh-nice', save: 'ta-da', edit: 'looking-good' };
const clips = new Map();
let audio;
let activeVoice;
let voiceRequest = 0;

// A quick toss, bin hit, metallic bounce and closing lid.
const dustbin = [
  { frequency: 360, end: 660, delay: 0, length: .09, type: 'sine', volume: .05 },
  { frequency: 175, end: 75, delay: .11, length: .12, type: 'triangle', volume: .07 },
  { frequency: 720, end: 460, delay: .16, length: .065, type: 'square', volume: .023 },
  { frequency: 305, end: 130, delay: .24, length: .10, type: 'triangle', volume: .046 },
];

export function soundEnabled() {
  try { return localStorage.getItem(preference) !== 'off'; } catch { return false; }
}

export function setSoundEnabled(enabled) {
  try { localStorage.setItem(preference, enabled ? 'on' : 'off'); } catch {}
  if (enabled) {
    unlockNotificationAudio();
    playNotificationSound('save');
  } else {
    stopVoice();
  }
}

export function unlockNotificationAudio() {
  if (!soundEnabled() || !window.AudioContext) return;
  try {
    audio ??= new window.AudioContext();
    if (audio.state === 'suspended') void audio.resume().catch(() => {});
  } catch {}
}

export function playNotificationSound(kind) {
  if (!soundEnabled() || !audio) return;
  const clip = voices[kind];
  if (clip) stopVoice();
  const request = voiceRequest;

  void audio.resume().then(async () => {
    if (!soundEnabled() || (clip && request !== voiceRequest)) return;
    if (!clip || kind === 'trash') playTune(kind);
    if (!clip) return;
    try {
      const buffer = await loadVoice(clip);
      if (!soundEnabled() || request !== voiceRequest) return;
      const source = audio.createBufferSource();
      const volume = audio.createGain();
      source.buffer = buffer;
      source.playbackRate.value = 1.1;
      volume.gain.value = .55;
      source.connect(volume).connect(audio.destination);
      source.onended = () => {
        if (activeVoice === source) activeVoice = undefined;
        source.disconnect();
        volume.disconnect();
      };
      source.start(audio.currentTime + (kind === 'trash' ? .18 : 0));
      activeVoice = source;
    } catch {
      if (kind !== 'trash' && soundEnabled() && request === voiceRequest) playTune(kind);
    }
  }).catch(() => {});
}

function stopVoice() {
  voiceRequest += 1;
  activeVoice?.stop();
  activeVoice = undefined;
}

function loadVoice(clip) {
  if (!clips.has(clip)) {
    clips.set(clip, fetch(`${import.meta.env.BASE_URL}assets/sounds/${clip}.wav`).then((response) => {
      if (!response.ok) throw new Error('Notification sound is unavailable');
      return response.arrayBuffer();
    }).then((bytes) => audio.decodeAudioData(bytes)).catch((error) => {
      clips.delete(clip);
      throw error;
    }));
  }
  return clips.get(clip);
}

function playTune(kind) {
  const start = audio.currentTime;
  const sequence = kind === 'trash' ? dustbin : (tunes[kind] ?? tunes.info).map((frequency, index) => ({
    frequency, delay: index * .12, length: .17, type: 'sine', volume: .045,
  }));
  for (const { frequency, end, delay, length, type, volume } of sequence) {
    const at = start + delay;
    const oscillator = audio.createOscillator();
    const envelope = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    if (end) {
      oscillator.frequency.setValueAtTime(frequency, at);
      oscillator.frequency.exponentialRampToValueAtTime(end, at + length);
    }
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(volume, at + .02);
    envelope.gain.exponentialRampToValueAtTime(.001, at + length - .01);
    oscillator.connect(envelope).connect(audio.destination);
    oscillator.start(at);
    oscillator.stop(at + length);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
  }
}

export const notificationStyles = {
  save: { icon: 'check2-circle', label: 'Saved' },
  edit: { icon: 'pencil-square', label: 'Edited' },
  delete: { icon: 'trash3', label: 'Deleted' },
  warning: { icon: 'exclamation-triangle', label: 'Warning' },
  netlify: { icon: 'cloud-arrow-up', label: 'Netlify' },
  info: { icon: 'bell', label: 'Notification' },
};
