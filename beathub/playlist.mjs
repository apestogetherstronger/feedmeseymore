import { delayMilliseconds, shuffled } from './queue.mjs';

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
const editor = document.getElementById('playlist-editor');
const countdown = document.getElementById('track-countdown');
const clock = document.getElementById('clock');
const player = document.getElementById('track-player');
const previous = document.getElementById('previous-track');
const next = document.getElementById('next-track');

let queue = [];
let currentIndex = null;
let countdownTimer;

try {
  const saved = localStorage.getItem(storageKey);
  if (saved !== null) input.value = saved;
} catch {
  // The player also works when the browser disallows persistent storage.
}

function hidePlayer() {
  clearTimeout(countdownTimer);
  countdownTimer = undefined;
  countdown.hidden = true;
  player.hidden = true;
  player.removeAttribute('src');
  player.title = 'Spotify track player';
}

function updateControls() {
  const waiting = countdownTimer !== undefined;
  const size = queue.length;
  chooser.disabled = waiting || !size;
  chooser.selectedIndex = currentIndex ?? -1;
  previous.disabled = waiting || currentIndex === null || currentIndex === 0;
  next.disabled = waiting || !size || currentIndex === size - 1;
  next.textContent = currentIndex === null ? 'Start' : 'Next track';

  if (currentIndex !== null) {
    position.textContent = 'Track ' + (currentIndex + 1) + ' of ' + size;
  } else {
    position.textContent = size ? size + (size === 1 ? ' track ready' : ' tracks ready') : 'No tracks loaded';
  }
}

function startTrack(index) {
  const track = queue[index];
  if (!track || countdownTimer !== undefined) return;

  hidePlayer();
  currentIndex = index;
  editor.open = false;
  countdown.hidden = false;
  const deadline = performance.now() + delayMilliseconds;

  function tick() {
    const remaining = deadline - performance.now();
    if (remaining > 0) {
      const seconds = Math.ceil(remaining / 1000);
      clock.textContent = '0:' + String(seconds).padStart(2, '0');
      countdownTimer = setTimeout(tick, Math.max(1, remaining - (seconds - 1) * 1000));
      return;
    }

    countdownTimer = undefined;
    countdown.hidden = true;
    player.title = track.label ? 'Spotify player for ' + track.label : 'Spotify track player';
    player.src = 'https://open.spotify.com/embed/track/' + track.id;
    player.hidden = false;
    updateControls();
  }

  tick();
  updateControls();
}

function applyPlaylist(shouldShuffle = false, save = false) {
  hidePlayer();
  currentIndex = null;
  const { tracks, skipped } = parsePlaylist(input.value);
  queue = shouldShuffle ? shuffled(tracks) : tracks;

  const options = document.createDocumentFragment();
  for (const [index, track] of queue.entries()) {
    const label = track.label ? (index + 1) + '. ' + track.label : 'Track ' + (index + 1);
    options.append(new Option(label));
  }
  chooser.replaceChildren(options);
  if (save && tracks.length) editor.open = false;
  updateControls();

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
chooser.addEventListener('change', () => startTrack(chooser.selectedIndex));
previous.addEventListener('click', () => startTrack(currentIndex - 1));
next.addEventListener('click', () => startTrack(currentIndex === null ? 0 : currentIndex + 1));
input.addEventListener('input', () => {
  status.textContent = 'Load or shuffle to apply your edits.';
});
applyPlaylist();
