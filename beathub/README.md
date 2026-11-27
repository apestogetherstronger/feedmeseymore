# BeatHub

BeatHub plays one randomly positioned 30-second excerpt at a time. Choose a music source and press **Next song**. Playback starts after a five-second countdown and pauses when the excerpt ends. The queue is shuffled once per pass through the selection.

## Spotify playlists

1. Open BeatHub over HTTPS. For local development, run this from the `beathub/` directory: `python3 -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000/`.
2. In the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard), create or open an app. Select **Web API** and **Web Playback SDK** if prompted. Register the exact redirect URL displayed under **Spotify setup** on the page.
3. Paste your app's **Client ID** on BeatHub and click **Connect Spotify**. Spotify handles sign-in. BeatHub uses Authorization Code with PKCE and needs only the Client ID.
4. Select a playlist you own or collaborate on. Click **Next song** when the browser player is ready.

Spotify playback requires a Premium account. Development-mode Spotify apps require the app owner to be a Premium subscriber. Users other than the app owner may need to be on the app's allowlist. BeatHub shows Spotify song details during playback. It uses a dedicated browser playback device. Spotify start and pause can vary slightly with browser and network latency.

## Local audio

Choose **Local audio**, then select audio files you have permission to play. Audio stays in your browser. **Reveal song** shows the filename of the current clip. The browser must support the selected file format. A track needs at least 30 seconds of audio.

## GitHub Pages

BeatHub is served from the `beathub/` directory in the [existing Pages site](https://apestogetherstronger.github.io/feedmeseymore/beathub/). It needs no build or backend. The Spotify Client ID is entered on the page. Tokens are stored in the current browser tab’s session storage and are cleared by **Disconnect Spotify**.
