# Antony C P — Developer Portfolio

Interactive, animated portfolio built from Antony C P's LinkedIn profile and auto-synced with GitHub (`antony2904`).

## Features
- **Interactive Animations:** HTML5 neural-constellation background, role typewriter, scroll-reveal staggers, animated timeline rail, 3D tilt & cursor spotlight cards, and magnetic CTAs (`prefers-reduced-motion` supported).
- **Auto-Update System (`GitHub + LinkedIn`):**
  - **Client-Side Auto-Sync (`js/sync.js` & `autoUpdatePortfolio()`):** Syncs live GitHub profile/repos and `data/linkedin.json` on load, every 15 minutes while open, on tab refocus, and on-demand via the **Sync Now** button.
  - **Scheduled GitHub Actions Auto-Sync (`.github/workflows/auto-sync.yml`):** Runs daily (`cron`) and on-demand (`workflow_dispatch`) to refresh `data/github.json` using `scripts/sync_portfolio.py` so repositories, pinned projects, and language stats stay current even under browser API rate limits.
  - **LinkedIn Data Export Auto-Import (`linkedin-import/`):** Drop LinkedIn's official exported CSVs (`Profile.csv`, `Positions.csv`, `Education.csv`, `Skills.csv`, `Certifications.csv`) into `linkedin-import/` and push to `main`—GitHub Actions automatically updates `data/linkedin.json` and redeploys GitHub Pages.
- **Zero-Build Static Hosting:** Pure HTML5, CSS3, and ES Modules—hosted directly at `https://antony2904.github.io/`.

## Local Preview & Manual Sync
```bash
python scripts/sync_portfolio.py
python -m http.server 8091
```
Open `http://localhost:8091` in your browser.
