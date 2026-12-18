export const DIFFICULTY_PRESETS = [
  { value: 600, label: 'Kolay' },
  { value: 1200, label: 'Orta' },
  { value: 1850, label: 'Zor' },
  { value: 2200, label: 'Usta' },
] as const;

export function getDifficultyLabel(elo: number): string {
  if (elo <= 900) return 'Kolay';
  if (elo <= 1550) return 'Orta';
  if (elo <= 2000) return 'Zor';
  return 'Usta';
}

export function snapDifficultyPreset(elo: number): number {
  let closest: number = DIFFICULTY_PRESETS[1].value;
  let minDiff = Infinity;
  for (const preset of DIFFICULTY_PRESETS) {
    const diff = Math.abs(preset.value - elo);
    if (diff < minDiff) {
      minDiff = diff;
      closest = preset.value;
    }
  }
  return closest;
}
