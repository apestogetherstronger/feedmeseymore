# BeatHub

The main page plays Spotify tracks in a single embedded player. Paste links or `spotify:track:` URIs into **Base playlist** and click **Load playlist** to use that order, or **Shuffle** to reorder the playback queue and write the new order into the text box. Click **Start**, **Previous**, or **Next track** to show a five-second countdown before the embedded player appears. BeatHub asks Spotify to start playback after the reveal. If your browser blocks automatic playback, click Spotify’s **Play** control. The base playlist and track picker are collapsed below the player. **Shuffle** opens the editor to show the new order. When a track is selected, BeatHub scrolls to the space between the player and playlist and shows a full-screen countdown there. The song details stay above the viewport once playback begins. Add comma-separated prompts under **Words**. Each track advances to the next word, wrapping to the beginning after the last one. The current word stays beside a spinning record once the countdown finishes. The page saves the base list locally when you load or shuffle it. It supports individual track links rather than expanding a Spotify playlist link.

The starter list contains 145 Hebrew and English tracks with top-10 placements on Israeli charts from the 1960s through 2026. The selections draw from the [Israeli chart archives](https://www.israelcharts.com/), [the Hebrew year-end charts](https://he.wikipedia.org/wiki/מצעד_הפזמונים_העברי_השנתי), [Galgalatz charts](https://glz.co.il/גלגלצ/כתבות/ארכיון-מצעדים) and [Spotify's daily chart for Israel](https://kworb.net/spotify/country/il_daily.html). Saved custom playlists are kept when the starter list changes.

The release date appears above the Spotify player when the countdown ends. **Keep** adds the current song to the active word's playlist. **Remove** takes that song out of the word's playlist. Each word's list appears below the word, ordered by release date from oldest to newest, with the release year in parentheses next to each title when available. These playlists are saved in the current browser.

The heart button saves the song to the active word's playlist and marks it with a heart. Tap either the filled button or the heart next to a saved song to clear the mark. To save a copy in another word's playlist, select the word from **Choose another word** and click **Add**. Each playlist has its own heart marks.

Use **Clear Playlist** at the bottom of the page to empty the base playlist, a specific word's playlist, or all word playlists. Choose a playlist in the dialog and confirm. The words stay available for future rounds.

Release dates for the starter playlist come from the Spotify catalog and historical release records. For a custom entry, use `Song — Artist | Spotify track link | YYYY-MM-DD` to supply a date. A year or year and month also work. If you provide a song and artist without a date, BeatHub looks for a matching catalog entry. Songs with unknown dates appear at the end of the list.

## Clip player

The separate [clip player](./clips.html) plays one randomly positioned 30-second excerpt at a time. Choose a music source and press **Next song**. Playback starts after a five-second countdown and pauses when the excerpt ends. The queue is shuffled once per pass through the selection.

## Spotify playlists

1. Open the clip player over HTTPS. For local development, run this from the `beathub/` directory: `python3 -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000/clips.html`.
2. Click **Connect Spotify** and authorize BeatHub in Spotify. BeatHub uses a configured Client ID and Authorization Code with PKCE.
3. Select a playlist you own or collaborate on. Click **Next song** when the browser player is ready.

The published app uses `https://apestogetherstronger.github.io/feedmeseymore/beathub.html` as its Spotify redirect URI. If Spotify reports an invalid redirect, compare the URL shown under **Spotify setup** with the exact URL registered in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard).

Spotify playback requires a Premium account. Development-mode Spotify apps require the app owner to be a Premium subscriber. Users other than the app owner may need to be on the app's allowlist. BeatHub shows Spotify song details during playback. It uses a dedicated browser playback device. Spotify start and pause can vary slightly with browser and network latency.

## Local audio

Choose **Local audio**, then select audio files you have permission to play. Audio stays in your browser. **Reveal song** shows the filename of the current clip. The browser must support the selected file format. A track needs at least 30 seconds of audio.

## GitHub Pages

BeatHub is served from the `beathub/` directory in the [existing Pages site](https://apestogetherstronger.github.io/feedmeseymore/beathub/). It needs no build or backend. Tokens are stored in the current browser tab’s session storage and are cleared by **Disconnect Spotify**.
