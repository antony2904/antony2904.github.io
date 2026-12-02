import {
  CERTIFICATIONS,
  EDUCATION,
  EXPERIENCES,
  PROFILE,
  SKILL_GROUPS,
} from './data.js';
import { fetchGitHubPortfolio } from './github.js';

const AUTO_SYNC_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Fetches LinkedIn portfolio sections from data/linkedin.json (updated via
 * GitHub Actions / official LinkedIn Data Export), with static fallback.
 */
export async function fetchLinkedInPortfolio({ force = false } = {}) {
  try {
    const url = `data/linkedin.json${force ? `?t=${Date.now()}` : ''}`;
    const res = await fetch(url, {
      cache: force ? 'no-store' : 'default',
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    return {
      profile: { ...PROFILE, ...(data.profile || {}) },
      experiences: Array.isArray(data.experiences) ? data.experiences : EXPERIENCES,
      education: Array.isArray(data.education) ? data.education : EDUCATION,
      skillGroups: Array.isArray(data.skillGroups) ? data.skillGroups : SKILL_GROUPS,
      certifications: Array.isArray(data.certifications)
        ? data.certifications
        : CERTIFICATIONS,
      lastUpdated: data.lastUpdated || null,
      source: 'json-sync',
    };
  } catch (err) {
    console.warn('Using bundled LinkedIn profile fallback:', err);
    return {
      profile: PROFILE,
      experiences: EXPERIENCES,
      education: EDUCATION,
      skillGroups: SKILL_GROUPS,
      certifications: CERTIFICATIONS,
      lastUpdated: null,
      source: 'fallback',
    };
  }
}

/**
 * Runs a coordinated auto-update across both LinkedIn data and GitHub API.
 */
export async function runAutoUpdate({ force = false, onSync } = {}) {
  const [linkedinData, githubData] = await Promise.all([
    fetchLinkedInPortfolio({ force }),
    fetchGitHubPortfolio(PROFILE.username, { force }),
  ]);

  const result = {
    linkedin: linkedinData,
    github: githubData,
    syncedAt: new Date().toISOString(),
  };

  if (typeof onSync === 'function') {
    onSync(result);
  }

  return result;
}

/**
 * Starts periodic background auto-syncing while the portfolio tab is open
 * and refreshes stale data when returning to the tab.
 */
export function startAutoUpdateLoop(syncCallback) {
  let lastRun = Date.now();

  const timerId = setInterval(() => {
    if (document.visibilityState === 'visible') {
      lastRun = Date.now();
      syncCallback({ force: true });
    }
  }, AUTO_SYNC_INTERVAL_MS);

  const onVisibilityChange = () => {
    if (
      document.visibilityState === 'visible' &&
      Date.now() - lastRun >= AUTO_SYNC_INTERVAL_MS
    ) {
      lastRun = Date.now();
      syncCallback({ force: true });
    }
  };

  document.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    clearInterval(timerId);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
