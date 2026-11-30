export function getDifficultyLabel(elo: number): string {
  if (elo < 900) return 'Çok Kolay';
  if (elo <= 1250) return 'Kolay';
  if (elo <= 1650) return 'Orta';
  if (elo <= 2050) return 'Zor';
  if (elo <= 2350) return 'Çok Zor';
  return 'Usta';
}
