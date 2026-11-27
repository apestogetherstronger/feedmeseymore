import { shuffled } from './queue.mjs';

const trackReference = /(?:https?:\/\/open\.spotify\.com\/(?:intl-[a-z0-9-]+\/)?(?:embed\/)?track\/|spotify:track:)([a-z0-9]{22})(?![a-z0-9])/gi;

export function parsePlaylist(text) {
  const tracks = [];
  let skipped = 0;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const links = [...line.matchAll(trackReference)];
    if (!links.length) {
      skipped++;
      continue;
    }
    const prefix = line.slice(0, links[0].index).trim();
    const label = links.length === 1 && prefix.endsWith('|') ? prefix.slice(0, -1).trim() : '';
    for (const link of links) tracks.push({ id: link[1], label });
  }
  return { tracks, skipped };
}

const storageKey = 'beathub.basePlaylist';
const input = document.getElementById('base-playlist');
const load = document.getElementById('load-playlist');
const shuffle = document.getElementById('shuffle-playlist');
const status = document.getElementById('playlist-status');
const position = document.getElementById('queue-position');
const chooser = document.getElementById('queue-tracks');
const player = document.getElementById('track-player');
const previous = document.getElementById('previous-track');
const next = document.getElementById('next-track');

let queue = [];
let currentIndex = 0;

try {
  const saved = localStorage.getItem(storageKey);
  if (saved !== null) input.value = saved;
} catch {
  // The player also works when the browser disallows persistent storage.
}

function showTrack(index) {
  currentIndex = index;
  const track = queue[index];
  const url = track ? 'https://open.spotify.com/embed/track/' + track.id : null;
  if (url && player.getAttribute('src') !== url) player.src = url;
  if (!url) player.removeAttribute('src');

  player.hidden = !track;
  player.title = track?.label ? 'Spotify player for ' + track.label : 'Spotify track player';
  chooser.disabled = !track;
  chooser.selectedIndex = track ? index : -1;
  previous.disabled = !track || index === 0;
  next.disabled = !track || index === queue.length - 1;
  position.textContent = track ? 'Track ' + (index + 1) + ' of ' + queue.length : 'No tracks loaded';
}

function applyPlaylist(shouldShuffle = false, save = false) {
  const { tracks, skipped } = parsePlaylist(input.value);
  queue = shouldShuffle ? shuffled(tracks) : tracks;

  const options = document.createDocumentFragment();
  for (const [index, track] of queue.entries()) {
    const label = track.label ? (index + 1) + '. ' + track.label : 'Track ' + (index + 1);
    options.append(new Option(label));
  }
  chooser.replaceChildren(options);
  showTrack(0);

  const messages = [];
  if (tracks.length) {
    messages.push(tracks.length + (tracks.length === 1 ? ' track' : ' tracks') +
      (shouldShuffle && tracks.length > 1 ? ' shuffled.' : ' loaded.'));
    if (skipped) messages.push(skipped + (skipped === 1 ? ' line skipped.' : ' lines skipped.'));
  } else {
    messages.push('Paste Spotify track links or URIs to load a playlist.');
    if (/open\.spotify\.com\/(?:intl-[a-z0-9-]+\/)?playlist\/|spotify:playlist:/i.test(input.value)) {
      messages.push('Paste the individual tracks from your Spotify playlist.');
    }
  }

  if (save) {
    try {
      localStorage.setItem(storageKey, input.value);
    } catch {
      messages.push('This browser could not save your base playlist.');
    }
  }
  status.textContent = messages.join(' ');
}

load.addEventListener('click', () => applyPlaylist(false, true));
shuffle.addEventListener('click', () => applyPlaylist(true, true));
chooser.addEventListener('change', () => showTrack(chooser.selectedIndex));
previous.addEventListener('click', () => showTrack(currentIndex - 1));
next.addEventListener('click', () => showTrack(currentIndex + 1));
input.addEventListener('input', () => {
  status.textContent = 'Load or shuffle to apply your edits.';
});
applyPlaylist();
