import { starterReleases } from './starter-releases.mjs?v=1';

const monthFormat = new Intl.DateTimeFormat('en', {
  month: 'long', year: 'numeric', timeZone: 'UTC',
});
const dateFormat = new Intl.DateTimeFormat('en', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
});

export function parseReleaseDate(value) {
  if (!/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(value ?? '')) return '';
  const fullDate = value.length === 10 ? value : value.padEnd(10, '-01');
  const date = new Date(fullDate);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === fullDate ? value : '';
}

export function formatReleaseDate(value) {
  if (value.length <= 4) return value;
  const date = new Date(value);
  return (value.length === 7 ? monthFormat : dateFormat).format(date);
}

export function trackInfo(track) {
  const bundled = starterReleases[track.id];
  return {
    id: track.id,
    label: track.label || bundled?.[0] || '',
    date: track.date || bundled?.[1] || '',
  };
}

async function fetchMetadata(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(4500) });
  if (!response.ok) throw new Error('Track metadata unavailable');
  return response.json();
}

function comparable(value) {
  return value.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

export async function completeTrackInfo(info) {
  try {
    if (!info.label) {
      const trackUrl = 'https://open.spotify.com/track/' + info.id;
      const data = await fetchMetadata('https://open.spotify.com/oembed?url=' + encodeURIComponent(trackUrl));
      return { ...info, label: typeof data.title === 'string' ? data.title : '' };
    }
    if (info.date) return info;
    const parts = info.label.split(' — ');
    if (parts.length !== 2 || !parts.every(part => part.trim())) return info;

    const [title, artist] = parts;
    const query = new URLSearchParams({
      term: title + ' ' + artist, country: 'IL', entity: 'song', limit: '20',
    });
    const data = await fetchMetadata('https://itunes.apple.com/search?' + query);
    const dates = data.results.filter(song => comparable(song.trackName ?? '') === comparable(title)
      && comparable(song.artistName ?? '') === comparable(artist))
      .map(song => parseReleaseDate(song.releaseDate?.slice(0, 10)))
      .filter(Boolean).sort();
    const date = dates[0] ?? '';
    return { ...info, date: date.endsWith('-01-01') ? date.slice(0, 4) : date };
  } catch {
    return info;
  }
}
