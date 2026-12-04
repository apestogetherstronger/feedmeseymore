# Feed Me, Seymore 🌱

A finite, intentional feed for content already captured in the Trello Learn system.

## Philosophy

This is not another recommendation engine. The feed ends. It is optimized for **worth my attention now**, not time-on-site.

## Workflow

1. Discover/save content normally (YouTube, X, web, etc.).
2. Trello remains the source of truth for curation.
3. `feed.json` is generated from worthwhile unconsumed Learn items and ranked using the Learn recommendation model.
4. Open the original content from the feed.
5. Use the Trello deep link to record the outcome:
   - consumed: archive the Trello card (positive signal)
   - not interested: move it to `Learn · Skipped` (negative signal)
   - durable reference: move it to `Learn · Reference`

The page deliberately has no infinite-scroll content generation.

## Publishing

GitHub Pages serves the repository root from `main`. It hosts the site but does not refresh the feed.

## Automated feed refresh

A scheduled ChatGPT task checks Trello's Learn · Inbox and the Feedme YouTube playlist every two hours. The Trello automation card defines what to check, how to curate items, and when to publish. Trello remains the source of truth.

When verified changes affect the feed, the task rebuilds `feed.json` on the cloud computer, publishes it to `main`, and reads it back to verify. It also maintains audio overviews for the top 10 Read articles, reusing existing audio when the underlying items haven't changed.

The feed page shows **Last checked** from [`run-status.json`](run-status.json), which is updated even when nothing new is found. Source-by-source results go in the Trello run log.

The cloud refresh does not use the legacy GitHub Actions refresh or need Trello credentials stored in GitHub.
