import { delayMilliseconds, shuffled } from './queue.mjs';

const trackReference = /(?:https?:\/\/open\.spotify\.com\/(?:intl-[a-z0-9-]+\/)?(?:embed\/)?track\/|spotify:track:)([a-z0-9]{22})(?![a-z0-9])/gi;

export function parsePlaylist(text) {
  const tracks = [];
  const lines = [];
  let skipped = 0;
  for (const line of text.split(/\r?\n/)) {
    const links = [...line.matchAll(trackReference)];
    if (!links.length) {
      if (line.trim()) skipped++;
      lines.push(line);
      continue;
    }
    const prefix = line.slice(0, links[0].index).trim();
    const label = links.length === 1 && prefix.endsWith('|') ? prefix.slice(0, -1).trim() : '';
    for (const [index, link] of links.entries()) {
      const start = index === 0 ? 0 : link.index;
      const trackText = links.length === 1 ? line : line.slice(start, links[index + 1]?.index).trimEnd();
      tracks.push({ id: link[1], label, text: trackText });
      lines.push(null);
    }
  }
  return { tracks, skipped, lines };
}

const storageKey = 'beathub.basePlaylist';
const wordsStorageKey = 'beathub.words';
const input = document.getElementById('base-playlist');
const load = document.getElementById('load-playlist');
const shuffle = document.getElementById('shuffle-playlist');
const status = document.getElementById('playlist-status');
const position = document.getElementById('queue-position');
const chooser = document.getElementById('queue-tracks');
const editor = document.getElementById('playlist-editor');
const space = document.getElementById('playlist-space');
const wordsEditor = document.getElementById('words-editor');
const wordList = document.getElementById('word-list');
const roundDisplay = document.getElementById('round-display');
const roundWord = document.getElementById('round-word');
const vinyl = document.getElementById('round-vinyl');
const countdown = document.getElementById('track-countdown');
const clock = document.getElementById('clock');
const player = document.getElementById('track-player');
const previous = document.getElementById('previous-track');
const next = document.getElementById('next-track');

let queue = [];
let currentIndex = null;
let wordIndex = 0;
let countdownTimer;
let iframeApi;
let activeEmbed;

window.onSpotifyIframeApiReady = api => { iframeApi = api; };
const spotifyScript = document.createElement('script');
spotifyScript.src = 'https://open.spotify.com/embed/iframe-api/v1';
spotifyScript.async = true;
document.head.append(spotifyScript);

// Match the previous bundled list even if its order was shuffled.
function playlistSignature(value) {
  const normalized = value.split(/\r?\n/).map(line => line.trim()).filter(Boolean).sort().join('\n');
  let hash = 2166136261;
  for (let index = 0; index < normalized.length; index++) {
    hash = Math.imul(hash ^ normalized.charCodeAt(index), 16777619);
  }
  return normalized.length + ':' + (hash >>> 0);
}

try {
  const saved = localStorage.getItem(storageKey);
  if (saved !== null && playlistSignature(saved) !== '10648:1720190064') input.value = saved;
  wordList.value = localStorage.getItem(wordsStorageKey) ?? '';
} catch {
  // The player also works when the browser disallows persistent storage.
}

function hidePlayer() {
  clearTimeout(countdownTimer);
  countdownTimer = undefined;
  roundDisplay.hidden = true;
  countdown.hidden = true;
  vinyl.hidden = true;
  space.classList.remove('playlist-space-active');
  player.hidden = true;
  const previousEmbed = activeEmbed;
  activeEmbed = undefined;
  previousEmbed?.controller?.destroy();
  player.replaceChildren();
}

function tryAutoplay(embed) {
  if (embed !== activeEmbed || player.hidden || !embed.ready || embed.playRequested) return;
  embed.playRequested = true;
  embed.controller.play();
}

function cueEmbed(embed) {
  if (!iframeApi || embed.mount) return;
  const mount = document.createElement('div');
  embed.mount = mount;
  player.replaceChildren(mount);
  try {
    iframeApi.createController(mount, { width: '100%', height: 152, uri: 'spotify:track:' + embed.track.id }, controller => {
      if (embed !== activeEmbed) {
        controller.destroy();
        return;
      }

      embed.controller = controller;
      controller.addListener('ready', () => {
        embed.ready = true;
        tryAutoplay(embed);
      });
    });
  } catch {
    embed.mount = undefined;
    player.replaceChildren();
  }
}

function revealEmbed(embed) {
  cueEmbed(embed);
  if (!embed.mount) {
    const frame = document.createElement('iframe');
    frame.src = 'https://open.spotify.com/embed/track/' + embed.track.id;
    frame.title = embed.track.label ? 'Spotify player for ' + embed.track.label : 'Spotify track player';
    frame.width = '100%';
    frame.height = '152';
    frame.allowFullscreen = true;
    frame.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
    player.replaceChildren(frame);
  }
  player.hidden = false;
  tryAutoplay(embed);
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
  wordsEditor.open = false;
  const words = wordList.value.split(',').map(word => word.trim()).filter(Boolean);
  const word = words[wordIndex] ?? '';
  wordIndex = words.length ? (wordIndex + 1) % words.length : 0;
  roundWord.textContent = word;
  roundWord.hidden = !word;
  space.classList.add('playlist-space-active');
  roundDisplay.hidden = false;
  countdown.hidden = false;
  const deadline = performance.now() + delayMilliseconds;
  const embed = { track };
  activeEmbed = embed;
  cueEmbed(embed);

  function tick() {
    const remaining = deadline - performance.now();
    if (remaining > 0) {
      const seconds = Math.ceil(remaining / 1000);
      clock.textContent = String(seconds);
      countdownTimer = setTimeout(tick, Math.max(1, remaining - (seconds - 1) * 1000));
      return;
    }

    const keepSpaceInView = Math.abs(space.getBoundingClientRect().top) < 48;
    countdownTimer = undefined;
    countdown.hidden = true;
    vinyl.hidden = false;
    updateControls();
    revealEmbed(embed);
    // Revealing the player adds height above the space.
    if (keepSpaceInView) space.scrollIntoView({ behavior: 'auto', block: 'start' });
  }

  tick();
  updateControls();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  space.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
}

function applyPlaylist(shouldShuffle = false, save = false) {
  hidePlayer();
  currentIndex = null;
  const { tracks, skipped, lines } = parsePlaylist(input.value);
  queue = shouldShuffle ? shuffled(tracks) : tracks;
  if (shouldShuffle) {
    let trackIndex = 0;
    input.value = lines.map(line => line === null ? queue[trackIndex++].text : line).join('\n');
    input.scrollTop = 0;
    input.scrollLeft = 0;
    editor.open = true;
  } else if (save && tracks.length) {
    editor.open = false;
  }

  const options = document.createDocumentFragment();
  for (const [index, track] of queue.entries()) {
    const label = track.label ? (index + 1) + '. ' + track.label : 'Track ' + (index + 1);
    options.append(new Option(label));
  }
  chooser.replaceChildren(options);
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
wordList.addEventListener('input', () => {
  wordIndex = 0;
  try {
    localStorage.setItem(wordsStorageKey, wordList.value);
  } catch {
    // The word list remains available for this session.
  }
});
applyPlaylist();
