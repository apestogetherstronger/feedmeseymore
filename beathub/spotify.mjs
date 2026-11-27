const clientId = 'e989cd30f98446a9aacc3135fbacd673';
const attemptKey = 'beathub.oauthAttempt';
const tokenKey = 'beathub.token';
const scopes = [
  'streaming', 'user-read-email', 'user-read-private', 'user-modify-playback-state',
  'playlist-read-private', 'playlist-read-collaborative',
];

const pageUri = new URL('.', location.href);
export const redirectUri = pageUri.href === 'https://apestogetherstronger.github.io/feedmeseymore/beathub/'
  ? new URL('../beathub.html', pageUri).href
  : pageUri.href;


function base64Url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

export async function authorize() {
  if (!globalThis.crypto?.subtle) throw new Error('Open BeatHub over HTTPS or at http://127.0.0.1.');
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(48)));
  const state = base64Url(crypto.getRandomValues(new Uint8Array(24)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  sessionStorage.setItem(attemptKey, JSON.stringify({ verifier, state }));
  const query = new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri, response_type: 'code',
    scope: scopes.join(' '), state, code_challenge_method: 'S256',
    code_challenge: base64Url(new Uint8Array(digest)),
  });
  location.assign('https://accounts.spotify.com/authorize?' + query);
}

let credentials = JSON.parse(sessionStorage.getItem(tokenKey) || 'null');
if (credentials && !credentials.clientId) {
  credentials.clientId = localStorage.getItem('beathub.clientId') || clientId;
}
let refreshRequest;

export function clearSession() {
  credentials = null;
  sessionStorage.removeItem(tokenKey);
}

async function exchange(fields, previousRefreshToken) {
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error('Spotify authorization failed. Check the redirect URL and reconnect.');
  const result = await response.json();
  return {
    clientId: fields.client_id,
    accessToken: result.access_token,
    refreshToken: result.refresh_token || previousRefreshToken,
    expires: Date.now() + result.expires_in * 1000,
  };
}

function saveToken(token) {
  credentials = token;
  sessionStorage.setItem(tokenKey, JSON.stringify(token));
}

export async function restoreSession() {
  const query = new URLSearchParams(location.search);
  if (!query.has('code') && !query.has('error')) return Boolean(credentials);

  history.replaceState(null, '', pageUri.href);
  const attempt = JSON.parse(sessionStorage.getItem(attemptKey) || 'null');
  sessionStorage.removeItem(attemptKey);
  if (query.has('error')) throw new Error('Spotify sign-in was declined.');
  if (!attempt || query.get('state') !== attempt.state) throw new Error('Spotify sign-in expired. Try connecting again.');

  saveToken(await exchange({
    client_id: attempt.clientId || clientId, grant_type: 'authorization_code',
    code: query.get('code'), redirect_uri: redirectUri, code_verifier: attempt.verifier,
  }));
  return true;
}

async function accessToken(previousToken) {
  if (!credentials) throw new Error('Connect Spotify to continue.');
  if (credentials.accessToken !== previousToken && credentials.expires - Date.now() > 60000) {
    return credentials.accessToken;
  }

  if (!refreshRequest) {
    const current = credentials;
    refreshRequest = exchange({
      client_id: current.clientId, grant_type: 'refresh_token', refresh_token: current.refreshToken,
    }, current.refreshToken).then(token => {
      if (credentials !== current) throw new Error('Spotify disconnected.');
      saveToken(token);
      return token.accessToken;
    }).finally(() => { refreshRequest = null; });
  }
  return refreshRequest;
}

async function api(path, options = {}, token) {
  const url = new URL(path, 'https://api.spotify.com/v1/');
  if (url.origin !== 'https://api.spotify.com' || !url.pathname.startsWith('/v1/')) {
    throw new Error('Spotify returned an invalid API URL.');
  }
  const authorization = token || await accessToken();
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: 'Bearer ' + authorization, ...(options.body && { 'Content-Type': 'application/json' }) },
    signal: AbortSignal.timeout(12000),
  });
  if (response.status === 401 && !token) return api(path, options, await accessToken(authorization));
  if (response.status === 429) throw new Error('Spotify is temporarily limiting requests. Try again in a moment.');
  if (response.status === 403) {
    const body = await response.json().catch(() => null);
    const details = [body?.error?.message, body?.error?.reason]
      .filter(detail => typeof detail === 'string' && detail.trim() && !/^forbidden$/i.test(detail.trim()))
      .join(' · ');
    const operation = url.pathname === '/v1/me' ? 'account access'
      : url.pathname === '/v1/me/playlists' ? 'playlist list access'
      : url.pathname.startsWith('/v1/playlists/') ? 'access to this playlist'
      : 'playback control';
    throw new Error('Spotify denied ' + operation + ' (403). ' +
      (details || 'Check the Spotify account and the app’s Users Management settings.'));
  }
  if (response.status === 404) throw new Error('Spotify could not find this playlist or playback device.');
  if (!response.ok) throw new Error('Spotify returned an error. Try again in a moment.');
  return response.status === 204 ? undefined : response.json();
}

async function list(path) {
  const items = [];
  while (path) {
    const page = await api(path);
    items.push(...page.items.filter(Boolean));
    path = page.next;
  }
  return items;
}

export async function playlists() {
  const [profile, result] = await Promise.all([api('me'), list('me/playlists?limit=50')]);
  return result.filter(item => item.owner?.id === profile.id || item.collaborative);
}

export async function tracks(playlistId) {
  const entries = await list('playlists/' + encodeURIComponent(playlistId) + '/items?limit=50');
  const songs = new Map();
  for (const entry of entries) {
    const song = entry.item || entry.track;
    if (entry.is_local || song?.is_local || song?.is_playable === false || song?.restrictions || song?.type !== 'track' ||
        !Number.isFinite(song.duration_ms) || song.duration_ms < 30000 || !song.uri || !song.external_urls?.spotify) continue;
    songs.set(song.uri, {
      id: song.uri,
      linkedFrom: song.linked_from?.uri,
      name: song.name,
      byline: song.artists?.map(artist => artist.name).join(', '),
      date: song.album?.release_date?.slice(0, 4),
      art: song.album?.images?.[0]?.url,
      url: song.external_urls.spotify,
      duration: song.duration_ms,
    });
  }
  return [...songs.values()];
}

let sdk;
function loadSdk() {
  if (window.Spotify?.Player) return Promise.resolve();
  if (!sdk) {
    sdk = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const fail = () => {
        clearTimeout(timeout);
        script.remove();
        reject(new Error('Spotify’s browser player could not load.'));
      };
      const timeout = setTimeout(fail, 15000);
      window.onSpotifyWebPlaybackSDKReady = () => {
        clearTimeout(timeout);
        resolve();
      };
      script.src = 'https://sdk.scdn.co/spotify-player.js';
      script.onerror = fail;
      document.head.append(script);
    }).catch(error => {
      sdk = null;
      throw error;
    });
  }
  return sdk;
}

export async function createPlayer(onDevice, onError) {
  await loadSdk();
  const player = new window.Spotify.Player({
    name: 'BeatHub',
    getOAuthToken: callback => {
      accessToken().then(callback).catch(error => onError(error.message));
    },
    volume: 0.7,
  });
  player.addListener('ready', event => onDevice(event.device_id));
  player.addListener('not_ready', () => onDevice(null));
  for (const event of ['initialization_error', 'authentication_error', 'account_error', 'playback_error']) {
    player.addListener(event, data => onError(data.message || 'Spotify playback failed.'));
  }
  player.addListener('autoplay_failed', () => onError('Your browser blocked playback. Press Stop and try Next song again.'));
  if (!await player.connect()) {
    player.disconnect();
    throw new Error('Spotify could not connect its browser player. Try reconnecting.');
  }
  return player;
}

export function playTrack(deviceId, song, position) {
  return api('me/player/play?device_id=' + encodeURIComponent(deviceId), {
    method: 'PUT',
    body: JSON.stringify({ uris: [song.id], position_ms: position }),
  });
}

export function pauseDevice(deviceId) {
  return api('me/player/pause?device_id=' + encodeURIComponent(deviceId), { method: 'PUT' });
}
