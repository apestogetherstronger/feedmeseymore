import * as spotify from './spotify.mjs';
import { clipOffset, clipSeconds, delayMilliseconds, shuffled } from './queue.mjs';

const el = id => document.getElementById(id);
const ui = Object.fromEntries([
  'spotify-mode', 'local-mode', 'spotify-source', 'local-source', 'setup', 'client-id',
  'connect', 'redirect', 'copy', 'connected', 'playlist', 'playlist-summary', 'disconnect',
  'files', 'file-summary', 'source-message', 'queue', 'display', 'waveform', 'clock', 'phase',
  'progress', 'track', 'art-link', 'art', 'track-link', 'local-title', 'track-meta',
  'spotify-credit', 'next', 'stop', 'reveal',
].map(id => [id, el(id)]));

const selections = {
  spotify: { queue: [], index: 0, last: null },
  local: { queue: [], index: 0, last: null },
};
let mode = 'spotify';
let player;
let deviceId;
let sessionVersion = 0;
let playlistVersion = 0;
let audioContext;
let activeRound;

ui.redirect.textContent = spotify.redirectUri;
ui['client-id'].value = spotify.savedClientId();
for (let index = 0; index < 41; index++) {
  const bar = document.createElement('i');
  bar.style.setProperty('--height', 5 + Math.round(36 * Math.abs(Math.sin(index * 1.55) * Math.cos(index / 8))) + 'px');
  bar.style.setProperty('--delay', -(index % 11) * 63 + 'ms');
  ui.waveform.append(bar);
}

function message(text = '', error = false) {
  ui['source-message'].textContent = text;
  ui['source-message'].dataset.error = String(error);
  ui['source-message'].hidden = !text;
}

function controls() {
  const selection = selections[mode];
  const busy = Boolean(activeRound);
  ui.next.disabled = busy || !selection.queue.length || (mode === 'spotify' && (!player || !deviceId));
  ui.stop.disabled = !busy || activeRound.stopping;
  ui.reveal.hidden = mode !== 'local';
  ui.reveal.disabled = !selection.last;
  ui['spotify-mode'].disabled = busy;
  ui['local-mode'].disabled = busy;
  ui.playlist.disabled = busy || ui.playlist.options.length < 2;
  ui.disconnect.disabled = busy;
  ui.files.disabled = busy;
  ui.queue.textContent = selection.queue.length
    ? selection.index + ' / ' + selection.queue.length + ' played'
    : '0 tracks';
}

function display(phase, label, seconds = clipSeconds, elapsed = 0) {
  ui.display.dataset.phase = phase;
  ui.phase.textContent = label;
  time(seconds, elapsed);
}

function time(seconds, elapsed) {
  const counter = Math.max(0, Math.ceil(seconds));
  ui.clock.textContent = Math.floor(counter / 60) + ':' + String(counter % 60).padStart(2, '0');
  ui.progress.value = elapsed;
}

function showTrack(track) {
  const isSpotify = mode === 'spotify';
  ui.track.hidden = !track;
  ui['track-link'].hidden = !isSpotify;
  ui['local-title'].hidden = isSpotify;
  ui['art-link'].hidden = !track?.art || !isSpotify;
  ui['spotify-credit'].hidden = !isSpotify;
  ui['track-link'].textContent = isSpotify && track ? track.name : '';
  ui['local-title'].textContent = !isSpotify && track ? track.name : '';
  ui['track-meta'].textContent = track ? [track.byline, track.date].filter(Boolean).join(' · ') : '';
  for (const link of [ui['art-link'], ui['track-link']]) {
    if (isSpotify && track?.url) link.href = track.url;
    else link.removeAttribute('href');
  }
  if (isSpotify && track?.art) ui.art.src = track.art;
  else ui.art.removeAttribute('src');
}

function setMode(nextMode) {
  mode = nextMode;
  for (const source of ['spotify', 'local']) {
    ui[source + '-mode'].setAttribute('aria-pressed', String(source === mode));
    ui[source + '-source'].hidden = source !== mode;
  }
  showTrack(null);
  message();
  const selection = selections[mode];
  const prompt = mode === 'spotify' ? 'Choose a playlist' : 'Choose audio files';
  display('idle', selection.queue.length ? 'Ready for the next song' : prompt);
  controls();
}

function replaceQueue(source, items) {
  selections[source] = { queue: shuffled(items), index: 0, last: null };
  if (mode === source) setMode(source);
}

async function connectPlayer() {
  const version = ++sessionVersion;
  ui.setup.hidden = true;
  ui.connected.hidden = false;
  message('Loading Spotify playlists…');

  const isCurrent = () => version === sessionVersion;
  const playerRequest = spotify.createPlayer(id => {
    if (!isCurrent()) return;
    deviceId = id;
    controls();
  }, error => {
    if (isCurrent() && mode === 'spotify') message(error, true);
  });
  const playlistRequest = spotify.playlists();

  const [device, playlists] = await Promise.allSettled([playerRequest, playlistRequest]);
  if (!isCurrent()) {
    if (device.status === 'fulfilled') device.value.disconnect();
    return;
  }
  if (device.status === 'fulfilled') player = device.value;
  if (playlists.status === 'fulfilled') {
    for (const playlist of playlists.value) ui.playlist.add(new Option(playlist.name, playlist.id));
  }
  const error = [device, playlists].find(result => result.status === 'rejected');
  if (mode === 'spotify') {
    if (error) message(error.reason.message, true);
    else message(ui.playlist.options.length < 2 ? 'No owned or collaborative playlists were found.' : '');
  }
  controls();
}

ui['spotify-mode'].onclick = () => setMode('spotify');
ui['local-mode'].onclick = () => setMode('local');
ui.connect.onclick = async () => {
  ui.connect.disabled = true;
  try {
    await spotify.authorize(ui['client-id'].value.trim());
  } catch (error) {
    message(error.message, true);
    ui.connect.disabled = false;
  }
};
ui.copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(spotify.redirectUri);
    message('Redirect URL copied.');
  } catch {
    message('Select and copy the redirect URL above.');
  }
};
ui.disconnect.onclick = () => {
  sessionVersion++;
  playlistVersion++;
  spotify.clearSession();
  player?.disconnect();
  player = null;
  deviceId = null;
  ui.playlist.replaceChildren(new Option('Choose a playlist', ''));
  ui['playlist-summary'].textContent = '';
  ui.connected.hidden = true;
  ui.setup.hidden = false;
  replaceQueue('spotify', []);
};

ui.playlist.onchange = async () => {
  const id = ui.playlist.value;
  const version = ++playlistVersion;
  replaceQueue('spotify', []);
  ui['playlist-summary'].textContent = id ? 'Loading tracks…' : '';
  if (!id) return;
  try {
    const tracks = await spotify.tracks(id);
    if (version !== playlistVersion) return;
    replaceQueue('spotify', tracks);
    ui['playlist-summary'].textContent = tracks.length
      ? tracks.length + ' playable track' + (tracks.length === 1 ? '' : 's')
      : 'No playable songs at least 30 seconds long.';
  } catch (error) {
    if (version !== playlistVersion) return;
    ui['playlist-summary'].textContent = 'Playlist could not be loaded.';
    if (mode === 'spotify') message(error.message, true);
  }
};

ui.files.onchange = () => {
  const uniqueFiles = new Map();
  for (const file of ui.files.files) {
    const id = [file.name, file.size, file.lastModified].join(':');
    uniqueFiles.set(id, { name: file.name.replace(/\.[^.]+$/, ''), file });
  }
  const files = [...uniqueFiles.values()];
  replaceQueue('local', files);
  ui['file-summary'].textContent = files.length
    ? files.length + ' audio file' + (files.length === 1 ? '' : 's') + ' selected'
    : 'Choose audio files to start.';
};
ui.reveal.onclick = () => showTrack(selections.local.last);

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    function abort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener('abort', abort, { once: true });
  });
}

async function countdown(signal) {
  const until = performance.now() + delayMilliseconds;
  while (performance.now() < until) {
    const remaining = until - performance.now();
    time(remaining / 1000, 0);
    await wait(Math.max(0, Math.min(remaining, 50)), signal);
  }
}

function isCurrentTrack(state, track) {
  const playing = state?.track_window?.current_track;
  return playing?.uri === track.id || playing?.linked_from?.uri === track.id ||
    Boolean(track.linkedFrom && playing?.uri === track.linkedFrom);
}

async function waitForSpotifyPlayback(round, track, start) {
  const signal = round.abort.signal;
  const deadline = performance.now() + 12000;
  while (performance.now() < deadline) {
    signal.throwIfAborted();
    const state = await round.player.getCurrentState();
    if (isCurrentTrack(state, track) && !state.paused && Math.abs(state.position - start) < 3000) return state;
    await wait(100, signal);
  }
  throw new Error('Spotify did not start in this browser. Try Next song again.');
}

async function spotifyClip(round, track) {
  const signal = round.abort.signal;
  const start = clipOffset(Math.max(30000, track.duration - 350));
  round.sentPlayback = true;
  await spotify.playTrack(round.device, track, start);
  signal.throwIfAborted();

  let state = await waitForSpotifyPlayback(round, track, start);
  signal.throwIfAborted();
  round.selection.index++;
  round.selection.last = track;
  display('playing', 'Playing clip');
  controls();
  const stopAt = start + clipSeconds * 1000;

  while (isCurrentTrack(state, track) && !state.paused && state.position < stopAt) {
    const remaining = stopAt - state.position;
    time(remaining / 1000, clipSeconds - remaining / 1000);
    await wait(Math.max(12, Math.min(remaining, 150)), signal);
    state = await round.player.getCurrentState();
  }
  signal.throwIfAborted();
}

async function pauseSpotify(round) {
  try {
    await round.player.pause();
  } catch {
    try {
      await spotify.pauseDevice(round.device);
    } catch {
      round.player.disconnect();
      if (player === round.player) {
        player = null;
        deviceId = null;
      }
      throw new Error('Spotify did not confirm the stop. BeatHub disconnected its browser player. Reconnect to continue.');
    }
  }
}

async function localClip(round, track, buffer) {
  const duration = buffer.duration * 1000;
  const offset = clipOffset(duration);
  if (offset === null) throw new Error('This file is shorter than 30 seconds. Try the next song.');
  const signal = round.abort.signal;
  const source = audioContext.createBufferSource();
  source.buffer = buffer;
  source.connect(audioContext.destination);
  round.source = source;
  const when = audioContext.currentTime;
  source.start(when, offset / 1000, clipSeconds);
  round.selection.index++;
  round.selection.last = track;
  display('playing', 'Playing clip');
  controls();
  while (audioContext.currentTime - when < clipSeconds) {
    const elapsed = audioContext.currentTime - when;
    time(clipSeconds - elapsed, elapsed);
    await wait(50, signal);
  }
}

async function nextRound() {
  if (activeRound || ui.next.disabled) return;
  const selection = selections[mode];
  if (selection.index >= selection.queue.length) {
    selection.queue = shuffled(selection.queue);
    if (selection.queue.length > 1 && selection.queue[0] === selection.last) {
      const end = selection.queue.length - 1;
      [selection.queue[0], selection.queue[end]] = [selection.queue[end], selection.queue[0]];
    }
    selection.index = 0;
  }
  const track = selection.queue[selection.index];
  const round = { abort: new AbortController(), selection, player, device: deviceId };
  activeRound = round;
  selection.last = null;
  showTrack(null);
  message();
  display('countdown', 'Clip starts in', delayMilliseconds / 1000);
  controls();

  let error;
  try {
    // Unlock audio from the user’s click, before the countdown creates an async gap.
    let preparation;
    if (mode === 'spotify') {
      preparation = round.player.activateElement();
    } else {
      audioContext ||= new AudioContext();
      preparation = audioContext.resume().then(async () => audioContext.decodeAudioData(await track.file.arrayBuffer()));
    }
    const [buffer] = await Promise.all([preparation, countdown(round.abort.signal)]);
    round.abort.signal.throwIfAborted();
    display('loading', 'Starting clip');
    if (mode === 'spotify') {
      showTrack(track);
      await spotifyClip(round, track);
    } else {
      await localClip(round, track, buffer);
    }
  } catch (failure) {
    if (!round.abort.signal.aborted) {
      error = failure;
      if (mode === 'local' && !selection.last) selection.index++;
    }
  } finally {
    round.abort.abort();
    try {
      if (round.sentPlayback) await pauseSpotify(round);
      round.source?.stop();
      round.source?.disconnect();
    } catch (failure) {
      error = failure;
    }
    activeRound = null;
    if (error) message(error.message || 'Playback failed.', true);
    const completed = !error && !round.stopping;
    display('idle', error ? 'Playback stopped' : completed ? 'Clip finished' : 'Stopped',
      completed ? 0 : clipSeconds, completed ? clipSeconds : 0);
    controls();
  }
}

ui.next.onclick = nextRound;
ui.stop.onclick = () => {
  if (!activeRound) return;
  activeRound.stopping = true;
  activeRound.abort.abort();
  controls();
};

window.addEventListener('pagehide', () => {
  activeRound?.source?.stop();
  activeRound?.abort.abort();
  player?.disconnect();
});

controls();
try {
  if (await spotify.restoreSession()) await connectPlayer();
} catch (error) {
  message(error.message, true);
}
