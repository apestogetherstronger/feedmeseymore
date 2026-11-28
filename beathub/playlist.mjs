import { delayMilliseconds, shuffled } from './queue.mjs';
import { completeTrackInfo, formatReleaseDate, parseReleaseDate, trackInfo } from './track-info.mjs?v=1';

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
    const date = links.length === 1
      ? parseReleaseDate(line.slice(links[0].index + links[0][0].length).match(/\|\s*([^|]+)$/)?.[1].trim())
      : '';
    for (const [index, link] of links.entries()) {
      const start = index === 0 ? 0 : link.index;
      const trackText = links.length === 1 ? line : line.slice(start, links[index + 1]?.index).trimEnd();
      tracks.push({ id: link[1], label, date, text: trackText });
      lines.push(null);
    }
  }
  return { tracks, skipped, lines };
}

const storageKey = 'beathub.basePlaylist';
const wordsStorageKey = 'beathub.words';
const wordPlaylistsKey = 'beathub.wordPlaylists';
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
const roundPrompt = document.getElementById('round-prompt');
const roundWord = document.getElementById('round-word');
const wordPlaylist = document.getElementById('word-playlist');
const roundPlayback = document.getElementById('round-playback');
const playerRelease = document.getElementById('player-release');
const keepTrack = document.getElementById('keep-track');
const removeTrack = document.getElementById('remove-track');
const heartTrack = document.getElementById('heart-track');
const addToWord = document.getElementById('add-to-word');
const destinationWord = document.getElementById('destination-word');
const addTrack = document.getElementById('add-track');
const wordSaveStatus = document.getElementById('word-save-status');
const clearButton = document.getElementById('clear-playlist');
const clearStatus = document.getElementById('clear-status');
const clearDialog = document.getElementById('clear-dialog');
const clearForm = document.getElementById('clear-form');
const clearTarget = document.getElementById('clear-target');
const cancelClear = document.getElementById('cancel-clear');
const confirmClear = document.getElementById('confirm-clear');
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
let wordPlaylists = new Map();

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
  wordPlaylists = new Map(JSON.parse(localStorage.getItem(wordPlaylistsKey) ?? '[]'));
} catch {
  // The player also works when the browser disallows persistent storage.
}

function hidePlayer() {
  clearTimeout(countdownTimer);
  countdownTimer = undefined;
  roundDisplay.hidden = true;
  countdown.hidden = true;
  vinyl.hidden = true;
  roundPlayback.hidden = true;
  playerRelease.hidden = true;
  wordSaveStatus.hidden = true;
  space.classList.remove('playlist-space-active');
  player.hidden = true;
  const previousEmbed = activeEmbed;
  activeEmbed = undefined;
  previousEmbed?.controller?.destroy();
  player.replaceChildren();
}

function showRelease(date) {
  playerRelease.textContent = date ? 'Released ' + formatReleaseDate(date) : 'Release date unavailable';
}

function configuredWords() {
  return wordList.value.split(',').map(word => word.trim()).filter(Boolean);
}

function renderDestinations(word, words) {
  const others = [...new Set(words)].filter(candidate => candidate !== word);
  addToWord.hidden = !others.length;
  destinationWord.replaceChildren(
    new Option('Choose another word', ''),
    ...others.map(candidate => new Option(candidate, candidate)),
  );
  addTrack.disabled = true;
}

function renderWordPlaylist(embed, focusTrackId) {
  const entries = wordPlaylists.get(embed.word) ?? [];
  const kept = entries.find(track => track.id === embed.track.id);
  keepTrack.disabled = Boolean(kept);
  keepTrack.textContent = kept ? 'Kept' : 'Keep';
  removeTrack.disabled = !kept;
  heartTrack.setAttribute('aria-pressed', String(Boolean(kept?.hearted)));
  heartTrack.textContent = kept?.hearted ? '♥' : '♡';
  const rows = document.createDocumentFragment();
  const sorted = [...entries].sort((first, second) =>
    (first.date || '9999').localeCompare(second.date || '9999')
    || first.label.localeCompare(second.label));
  let focusLink;
  for (const track of sorted) {
    const row = document.createElement('li');
    const title = document.createElement('a');
    title.href = 'https://open.spotify.com/track/' + track.id;
    title.target = '_blank';
    title.rel = 'noopener';
    title.dir = 'auto';
    title.textContent = track.label || 'Spotify track';
    if (track.id === focusTrackId) focusLink = title;
    row.append(title);
    if (track.date) {
      const year = document.createElement('span');
      year.className = 'saved-release';
      year.textContent = '(' + track.date.slice(0, 4) + ')';
      row.append(' ', year);
    }
    if (track.hearted) {
      const heart = document.createElement('button');
      heart.type = 'button';
      heart.className = 'saved-heart';
      heart.textContent = '♥';
      heart.setAttribute('aria-label', 'Unheart ' + title.textContent);
      heart.addEventListener('click', () => {
        setTrackHeart(embed.word, track, false);
        renderWordPlaylist(embed, track.id);
      });
      row.append(' ', heart);
    }
    rows.append(row);
  }
  wordPlaylist.replaceChildren(rows);
  wordPlaylist.hidden = !entries.length;
  focusLink?.focus({ preventScroll: true });
}

function setWordPlaylist(word, entries) {
  if (entries.length) wordPlaylists.set(word, entries);
  else wordPlaylists.delete(word);
}

function showWordSaveStatus(message) {
  wordSaveStatus.textContent = message;
  wordSaveStatus.hidden = !message;
}

function persistWordPlaylists(message) {
  try {
    localStorage.setItem(wordPlaylistsKey, JSON.stringify([...wordPlaylists]));
    if (message !== undefined) showWordSaveStatus(message);
    return true;
  } catch {
    showWordSaveStatus('This browser could only save the playlist for this session.');
    return false;
  }
}

function saveRoundTrack(keep) {
  const embed = activeEmbed;
  if (!embed?.word || roundPlayback.hidden) return;
  const entries = wordPlaylists.get(embed.word) ?? [];
  const updated = keep ? [...entries, embed.info] : entries.filter(track => track.id !== embed.track.id);
  setWordPlaylist(embed.word, updated);
  persistWordPlaylists('');
  renderWordPlaylist(embed);
  // Keep keyboard focus in the round when the pressed control becomes disabled.
  (keep ? removeTrack : keepTrack).focus();
}

function setTrackHeart(word, track, hearted) {
  const entries = wordPlaylists.get(word) ?? [];
  const saved = entries.find(entry => entry.id === track.id);
  const updated = { ...(saved ?? track), hearted };
  setWordPlaylist(word, saved ? entries.map(entry => entry === saved ? updated : entry) : [...entries, updated]);
  persistWordPlaylists('');
}

function toggleRoundHeart() {
  const embed = activeEmbed;
  if (!embed?.word || roundPlayback.hidden) return;
  const saved = wordPlaylists.get(embed.word)?.find(track => track.id === embed.track.id);
  setTrackHeart(embed.word, embed.info, !saved?.hearted);
  renderWordPlaylist(embed);
}

function saveToAnotherWord() {
  const embed = activeEmbed;
  const word = destinationWord.value;
  if (!embed || roundPlayback.hidden || !word || word === embed.word) return;
  const entries = wordPlaylists.get(word) ?? [];
  if (entries.some(track => track.id === embed.track.id)) {
    showWordSaveStatus('Already in ' + word + '.');
    return;
  }
  setWordPlaylist(word, [...entries, embed.info]);
  persistWordPlaylists('Added to ' + word + '.');
}

function choosePlaylistToClear() {
  const options = [new Option('Choose a playlist', '')];
  if (queue.length || input.value.trim()) {
    options.push(new Option('Base playlist', 'base'));
  }
  if (wordPlaylists.size > 1) {
    options.push(new Option('All word playlists', 'all-words'));
  }
  for (const word of [...wordPlaylists.keys()].sort((first, second) => first.localeCompare(second))) {
    options.push(new Option('Word: ' + word, 'word:' + word));
  }
  if (options.length === 1) {
    clearStatus.textContent = 'There are no playlists with songs to clear.';
    return;
  }
  clearStatus.textContent = '';
  clearTarget.replaceChildren(...options);
  confirmClear.disabled = true;
  clearDialog.showModal();
  clearTarget.focus();
}

function clearSelectedPlaylist(event) {
  event.preventDefault();
  const target = clearTarget.value;
  if (!target) return;
  let message;
  let saved;
  if (target === 'base') {
    input.value = '';
    saved = applyPlaylist(false, true);
    message = 'Base playlist cleared';
  } else {
    if (target === 'all-words') {
      wordPlaylists.clear();
      message = 'All word playlists cleared';
    } else {
      const word = target.slice('word:'.length);
      wordPlaylists.delete(word);
      message = 'Playlist cleared for ' + word;
    }
    saved = persistWordPlaylists('');
    if (activeEmbed) renderWordPlaylist(activeEmbed);
  }
  clearDialog.close();
  clearStatus.textContent = message + (saved ? '.' : ' for this session.');
}

async function resolveRoundTrack(embed) {
  const info = await completeTrackInfo(embed.info);
  if (info.label === embed.info.label && info.date === embed.info.date) return;
  embed.info = info;
  let filledMissingInfo = false;
  for (const [word, entries] of wordPlaylists) {
    if (!entries.some(track => track.id === info.id && (!track.label || !track.date))) continue;
    setWordPlaylist(word, entries.map(track => track.id === info.id
      ? { ...track, label: track.label || info.label, date: track.date || info.date }
      : track));
    filledMissingInfo = true;
  }
  if (filledMissingInfo) persistWordPlaylists();
  if (embed === activeEmbed) showRelease(info.date);
  if (activeEmbed && (filledMissingInfo || embed === activeEmbed)) renderWordPlaylist(activeEmbed);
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
  const words = configuredWords();
  const word = words[wordIndex] ?? '';
  wordIndex = words.length ? (wordIndex + 1) % words.length : 0;
  roundWord.textContent = word;
  roundPrompt.hidden = !word;
  space.classList.add('playlist-space-active');
  roundDisplay.hidden = false;
  countdown.hidden = false;
  const deadline = performance.now() + delayMilliseconds;
  const info = trackInfo(track);
  const embed = { track, word, info };
  activeEmbed = embed;
  renderWordPlaylist(embed);
  renderDestinations(word, words);
  showRelease(info.date);
  if (!info.date || !info.label) resolveRoundTrack(embed);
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
    roundPlayback.hidden = !word;
    playerRelease.hidden = false;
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

  let saved = false;
  if (save) {
    try {
      localStorage.setItem(storageKey, input.value);
      saved = true;
    } catch {
      messages.push('This browser could not save your base playlist.');
    }
  }
  status.textContent = messages.join(' ');
  return saved;
}

load.addEventListener('click', () => applyPlaylist(false, true));
shuffle.addEventListener('click', () => applyPlaylist(true, true));
chooser.addEventListener('change', () => startTrack(chooser.selectedIndex));
previous.addEventListener('click', () => startTrack(currentIndex - 1));
next.addEventListener('click', () => startTrack(currentIndex === null ? 0 : currentIndex + 1));
keepTrack.addEventListener('click', () => saveRoundTrack(true));
removeTrack.addEventListener('click', () => saveRoundTrack(false));
heartTrack.addEventListener('click', toggleRoundHeart);
destinationWord.addEventListener('change', () => {
  addTrack.disabled = !destinationWord.value;
  showWordSaveStatus('');
});
addTrack.addEventListener('click', saveToAnotherWord);
clearButton.addEventListener('click', choosePlaylistToClear);
clearTarget.addEventListener('change', () => {
  confirmClear.disabled = !clearTarget.value;
});
cancelClear.addEventListener('click', () => clearDialog.close());
clearForm.addEventListener('submit', clearSelectedPlaylist);
window.addEventListener('storage', event => {
  if (event.key !== wordPlaylistsKey) return;
  try {
    wordPlaylists = new Map(JSON.parse(event.newValue ?? '[]'));
    if (activeEmbed) renderWordPlaylist(activeEmbed);
  } catch {
    // Leave the current playlists usable if storage data is malformed.
  }
});
input.addEventListener('input', () => {
  status.textContent = 'Load or shuffle to apply your edits.';
});
wordList.addEventListener('input', () => {
  wordIndex = 0;
  if (activeEmbed) renderDestinations(activeEmbed.word, configuredWords());
  try {
    localStorage.setItem(wordsStorageKey, wordList.value);
  } catch {
    // The word list remains available for this session.
  }
});
applyPlaylist();
