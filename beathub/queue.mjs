export const clipSeconds = 30;
export const delayMilliseconds = 5000;

export function shuffled(tracks, random = Math.random) {
  const queue = [...tracks];
  for (let index = queue.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [queue[index], queue[swap]] = [queue[swap], queue[index]];
  }
  return queue;
}

export function clipOffset(duration, random = Math.random) {
  const lastStart = Math.floor(duration - clipSeconds * 1000);
  if (!Number.isFinite(lastStart) || lastStart < 0) return null;
  return Math.floor(random() * (lastStart + 1));
}
