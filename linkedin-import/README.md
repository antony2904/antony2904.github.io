# LinkedIn Auto-Import Folder

LinkedIn blocks unauthenticated automated scraping (HTTP 999 / authwall), so the safest and official way to auto-update your LinkedIn sections is via **LinkedIn's Data Export**:

1. On LinkedIn, go to **Settings & Privacy -> Data privacy -> Get a copy of your data**.
2. Select **Profile**, **Positions**, **Education**, **Skills**, and **Certifications** (or download the fast archive).
3. Drop the exported CSV files (`Profile.csv`, `Positions.csv`, `Education.csv`, `Skills.csv`, `Certifications.csv`) into this `linkedin-import/` folder and push to `main`.
4. GitHub Actions (`.github/workflows/auto-sync.yml`) will automatically parse the CSVs, update `data/linkedin.json`, commit the changes, and redeploy `https://antony2904.github.io/`.

GitHub profile stats, repositories, pinned projects, and language breakdowns update **fully automatically** both on every page load via the GitHub REST API and daily via GitHub Actions.
