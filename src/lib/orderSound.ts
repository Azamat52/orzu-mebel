// Keep the unlocked context across admin route changes. Recreate closed contexts.
let context: AudioContext | null = null;
export function soundIsReady() {
  return context?.state === 'running';
}
export async function unlockOrderSound() {
  if (!context || context.state === 'closed') context = new AudioContext();
  if (context.state !== 'running') await context.resume();
  return soundIsReady();
}
export function playOrderSound() {
  if (!context || context.state !== 'running') return false;
  const audio = context;
  [660, 880, 1046].forEach((frequency, index) => {
    const oscillator = audio.createOscillator(),
      gain = audio.createGain(),
      start = audio.currentTime + index * 0.16;
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.18, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);
    oscillator.start(start);
    oscillator.stop(start + 0.3);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
  });
  return true;
}
