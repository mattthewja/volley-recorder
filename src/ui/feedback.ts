let context: AudioContext | undefined;
let nextActionAt = 0;

export function prepareFeedback() {
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume().catch(() => undefined);
  } catch {
    // Audio is optional; an unavailable output must not block recording.
  }
}

export function playFeedback(cue: "saved" | "complete" | "error") {
  if (!context || context.state !== "running") return;
  try {
    const start = context.currentTime;
    if (cue === "saved" && start < nextActionAt) return;
    nextActionAt = start + 0.055;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const duration = cue === "saved" ? 0.045 : 0.14;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(cue === "error" ? 240 : 440, start);
    if (cue !== "saved") oscillator.frequency.exponentialRampToValueAtTime(cue === "error" ? 150 : 660, start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.035, start + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(start);
    oscillator.stop(start + duration);
  } catch {
    // Playback failures do not change whether an edit was saved.
  }
}
