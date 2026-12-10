export function checkpointPosition(
  raw: string | null,
  duration: number,
): number | null {
  if (raw === null || !Number.isFinite(duration)) return null;
  const position = Number(raw);
  return Number.isFinite(position) && position >= 1 && position < duration
    ? position
    : null;
}

export function bufferedAhead(buffered: TimeRanges, position: number): number {
  for (let index = 0; index < buffered.length; index += 1) {
    const end = buffered.end(index);
    if (buffered.start(index) <= position && position <= end)
      return end - position;
  }
  return 0;
}
