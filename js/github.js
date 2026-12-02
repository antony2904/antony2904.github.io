import { FALLBACK_REPOS, PINNED_REPO_NAMES, PROFILE } from './data.js';

const CACHE_KEY = 'antony_gh_cache_v2';
const CACHE_TTL_MS = 15 * 60 * 1000;

export const LANG_COLORS = {
  Python: '#3572A5',
  JavaScript: '#f1e05a',
  HTML: '#e34c26',
  CSS: '#563d7c',
  'Jupyter Notebook': '#DA5B0B',
  TypeScript: '#3178c6',
  Other: '#64748b',
};

/**
 * Classifies a repository into portfolio filter categories.
 */
export function classifyRepo(repo) {
  const haystack = `${repo.name} ${repo.description || ''} ${repo.language || ''}`.toLowerCase();
  const isAiMl =
    /(?:^|[^a-z])(ai|ml|machine learning|prediction|scikit|pandas|numpy|seaborn|matplotlib|jupyter|data_lst|module-)/i.test(
      haystack,
    );

  if (isAiMl) {
    return 'ai';
  }
  if (
    /(fastapi|django|flask|pydantic|uvicorn|bank_account|e-commerce|movie|todo)/i.test(
      haystack,
    ) ||
    repo.language === 'Python'
  ) {
    return 'backend';
  }
  return 'web';
}

/**
 * Aggregates repository language counts for the GitHub telemetry bar.
 */
export function computeLanguageStats(repos) {
  const counts = {};
  let total = 0;

  for (const repo of repos) {
    if (repo.fork) continue;
    const lang = repo.language || 'Other';
    counts[lang] = (counts[lang] || 0) + 1;
    total += 1;
  }

  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([language, count]) => ({
      language,
      count,
      percent: total ? Math.round((count / total) * 100) : 0,
      color: LANG_COLORS[language] || LANG_COLORS.Other,
    }));
}

async function fetchRepoSnapshot(force = false) {
  try {
    const res = await fetch(`data/github.json${force ? `?t=${Date.now()}` : ''}`, {
      cache: force ? 'no-store' : 'default',
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Fetches live user and repository data from the GitHub REST API,
 * backed by GitHub Actions data/github.json and verified static fallback.
 */
export async function fetchGitHubPortfolio(
  username = PROFILE.username,
  { force = false } = {},
) {
  if (!force) {
    try {
      const cachedRaw = sessionStorage.getItem(CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (Date.now() - cached.timestamp < CACHE_TTL_MS) {
          return { ...cached.payload, source: 'cached' };
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }

  const snapshotPromise = fetchRepoSnapshot(force);

  try {
    const [userRes, reposRes, snapshot] = await Promise.all([
      fetch(`https://api.github.com/users/${username}`, {
        cache: force ? 'no-store' : 'default',
      }),
      fetch(`https://api.github.com/users/${username}/repos?sort=updated&per_page=100`, {
        cache: force ? 'no-store' : 'default',
      }),
      snapshotPromise,
    ]);

    if (!userRes.ok || !reposRes.ok) {
      throw new Error(`GitHub API HTTP ${userRes.status}/${reposRes.status}`);
    }

    const user = await userRes.json();
    const repos = await reposRes.json();
    const pinnedSet = new Set(snapshot?.pinnedRepoNames || [...PINNED_REPO_NAMES]);

    const sortedRepos = [...repos].sort((a, b) => {
      const aPinned = pinnedSet.has(a.name) ? 1 : 0;
      const bPinned = pinnedSet.has(b.name) ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      return new Date(b.updated_at) - new Date(a.updated_at);
    });

    const payload = {
      user,
      repos: sortedRepos,
      pinnedRepoNames: [...pinnedSet],
      lastSyncedAt: new Date().toISOString(),
    };

    try {
      sessionStorage.setItem(
        CACHE_KEY,
        JSON.stringify({ timestamp: Date.now(), payload }),
      );
    } catch {
      // Ignore quota errors
    }

    return { ...payload, source: 'live' };
  } catch (err) {
    console.warn('GitHub live fetch unavailable, checking Actions snapshot:', err);
    const snapshot = await snapshotPromise;
    if (snapshot?.repos?.length) {
      return {
        user: snapshot.user,
        repos: snapshot.repos,
        pinnedRepoNames: snapshot.pinnedRepoNames || [...PINNED_REPO_NAMES],
        lastSyncedAt: snapshot.lastSyncedAt || null,
        source: 'actions-snapshot',
      };
    }

    return {
      user: {
        name: PROFILE.name,
        login: PROFILE.username,
        bio: 'Python Full Stack Developer',
        public_repos: 18,
        followers: 0,
        following: 1,
        avatar_url: PROFILE.avatarUrl,
      },
      repos: FALLBACK_REPOS,
      pinnedRepoNames: [...PINNED_REPO_NAMES],
      lastSyncedAt: null,
      source: 'fallback',
    };
  }
}
