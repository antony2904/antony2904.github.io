import {
  CERTIFICATIONS,
  EDUCATION,
  EXPERIENCES,
  FALLBACK_REPOS,
  PINNED_REPO_NAMES,
  PROFILE,
  SKILL_GROUPS,
} from './data.js';
import {
  LANG_COLORS,
  classifyRepo,
  computeLanguageStats,
} from './github.js';
import { runAutoUpdate, startAutoUpdateLoop } from './sync.js';
import {
  initCounters,
  initInteractiveSurfaces,
  initNeuralCanvas,
  initScrollEffects,
  initTypewriter,
  observeReveals,
} from './animations.js';

let currentProfile = { ...PROFILE };
let currentExperiences = [...EXPERIENCES];
let currentEducation = [...EDUCATION];
let currentSkillGroups = [...SKILL_GROUPS];
let currentCertifications = [...CERTIFICATIONS];
let allRepos = [...FALLBACK_REPOS];
let pinnedRepoNames = new Set(PINNED_REPO_NAMES);

let currentRepoFilter = 'featured';
let currentRepoQuery = '';
let currentCertFilter = 'all';

function escapeHtml(text = '') {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatRepoTitle(name = '') {
  return escapeHtml(name).replace(/([_-])/g, '$1<wbr>');
}

function formatRepoDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });
}

function formatSyncTime(iso) {
  if (!iso) return 'Just now';
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderEducation() {
  const container = document.getElementById('educationList');
  if (!container) return;

  container.innerHTML = currentEducation
    .map(
      (edu) => `
      <div class="edu-item">
        <p class="edu-item__school">${escapeHtml(edu.school)}</p>
        <p class="edu-item__degree">${escapeHtml(edu.degree)}</p>
        <span class="edu-item__meta">${escapeHtml(edu.period)}</span>
      </div>
    `,
    )
    .join('');
}

function renderExperience() {
  const timeline = document.getElementById('experienceTimeline');
  if (!timeline) return;

  const rail = timeline.querySelector('.timeline__rail');
  const cardsHtml = currentExperiences
    .map(
      (exp, idx) => `
      <article class="timeline-item glass-card reveal" data-delay="${idx * 70}">
        <span class="timeline-item__node" aria-hidden="true"></span>
        <div class="timeline-item__header">
          <div>
            <h3 class="timeline-item__role">${escapeHtml(exp.role)}</h3>
            <div class="timeline-item__company">
              ${escapeHtml(exp.company)} · <span class="mono-muted">${escapeHtml(exp.location)}</span>
            </div>
          </div>
          <span class="timeline-item__date">${escapeHtml(exp.period)}</span>
        </div>
        <ul class="timeline-item__points">
          ${(exp.points || []).map((pt) => `<li>${escapeHtml(pt)}</li>`).join('')}
        </ul>
        <div class="timeline-item__chips">
          ${(exp.skills || []).map((sk) => `<span class="chip">${escapeHtml(sk)}</span>`).join('')}
        </div>
      </article>
    `,
    )
    .join('');

  timeline.innerHTML = '';
  if (rail) timeline.appendChild(rail);
  timeline.insertAdjacentHTML('beforeend', cardsHtml);
  observeReveals(timeline);
  initInteractiveSurfaces(timeline);
}

function renderSkills() {
  const grid = document.getElementById('skillsGrid');
  if (!grid) return;

  grid.innerHTML = currentSkillGroups
    .map(
      (group, idx) => `
      <article class="glass-card reveal" data-delay="${idx * 80}">
        <div class="skill-group__head">
          <h3 class="skill-group__title">${escapeHtml(group.title)}</h3>
          <span class="mono-badge">${escapeHtml(group.badge)}</span>
        </div>
        <div class="skill-group__pills">
          ${(group.items || []).map((item) => `<span class="skill-pill">${escapeHtml(item)}</span>`).join('')}
        </div>
      </article>
    `,
    )
    .join('');

  observeReveals(grid);
  initInteractiveSurfaces(grid);
}

function renderCertifications() {
  const grid = document.getElementById('certsGrid');
  if (!grid) return;

  const filtered = currentCertifications.filter(
    (c) => currentCertFilter === 'all' || c.category === currentCertFilter,
  );

  grid.innerHTML = filtered
    .map(
      (cert, idx) => `
        <article class="glass-card cert-card reveal" data-delay="${(idx % 6) * 50}">
          <div>
            <span class="cert-card__issuer">${escapeHtml(cert.issuer)}</span>
            <h3 class="cert-card__title">${escapeHtml(cert.title)}</h3>
            <p class="cert-card__meta">
              Issued ${escapeHtml(cert.issued)} · ID: ${escapeHtml(cert.credentialId)}
            </p>
          </div>
          <a
            href="${escapeHtml(cert.url)}"
            target="_blank"
            rel="noopener noreferrer"
            class="cert-card__verify"
          >
            <span>Verify Credential</span>
            <span aria-hidden="true">↗</span>
          </a>
        </article>
      `,
    )
    .join('');

  observeReveals(grid);
  initInteractiveSurfaces(grid);
}

function renderProjects() {
  const grid = document.getElementById('projectsGrid');
  if (!grid) return;

  const query = currentRepoQuery.trim().toLowerCase();

  const filtered = allRepos.filter((repo) => {
    const isPinned = pinnedRepoNames.has(repo.name);
    const category = classifyRepo(repo);

    if (currentRepoFilter === 'featured' && !isPinned) return false;
    if (
      currentRepoFilter !== 'all' &&
      currentRepoFilter !== 'featured' &&
      category !== currentRepoFilter
    ) {
      return false;
    }

    if (!query) return true;
    const text = `${repo.name} ${repo.description || ''} ${repo.language || ''}`.toLowerCase();
    return text.includes(query);
  });

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="glass-card projects-empty">
        No repositories matched your filter. Try switching to <strong>All Repositories</strong>.
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered
    .map((repo, idx) => {
      const isPinned = pinnedRepoNames.has(repo.name);
      const lang = repo.language || 'Python / Docs';
      const langColor = LANG_COLORS[repo.language] || LANG_COLORS.Other;
      const desc =
        repo.description ||
        'Repository hosted on GitHub — click to inspect source code and commits.';

      return `
        <article class="glass-card project-card tilt-card reveal" data-tilt data-delay="${(idx % 6) * 60}">
          <div>
            <div class="project-card__top">
              <span class="mono-badge">${escapeHtml(classifyRepo(repo).toUpperCase())}</span>
              ${isPinned ? '<span class="project-card__pinned">Pinned</span>' : ''}
            </div>
            <h3 class="project-card__title">${formatRepoTitle(repo.name)}</h3>
            <p class="project-card__desc">${escapeHtml(desc)}</p>
          </div>
          <div class="project-card__footer">
            <span class="project-card__lang">
              <span class="lang-legend__swatch" style="background:${langColor}"></span>
              <span>${escapeHtml(lang)}</span>
            </span>
            <span>Updated ${escapeHtml(formatRepoDate(repo.updated_at))}</span>
            <a
              href="${escapeHtml(repo.html_url)}"
              target="_blank"
              rel="noopener noreferrer"
              class="project-card__link"
            >
              Code ↗
            </a>
          </div>
        </article>
      `;
    })
    .join('');

  observeReveals(grid);
  initInteractiveSurfaces(grid);
}

function renderGitHubTelemetry({ user, repos, source, syncedAt }) {
  const nameEl = document.getElementById('ghName');
  const loginEl = document.getElementById('ghLogin');
  const bioEl = document.getElementById('ghBio');
  const countEl = document.getElementById('ghRepoCount');
  const followersEl = document.getElementById('ghFollowers');
  const followingEl = document.getElementById('ghFollowing');
  const syncStatusEl = document.getElementById('ghSyncStatus');
  const syncBadgeEl = document.getElementById('githubSyncBadge');
  const statReposEl = document.getElementById('statRepos');
  const langBarEl = document.getElementById('langBar');
  const langLegendEl = document.getElementById('langLegend');

  if (nameEl && user.name) nameEl.textContent = user.name;
  if (loginEl && user.login) loginEl.textContent = `@${user.login}`;
  if (bioEl && user.bio) bioEl.textContent = user.bio;
  if (countEl) countEl.textContent = user.public_repos ?? repos.length;
  if (followersEl) followersEl.textContent = user.followers ?? 0;
  if (followingEl) followingEl.textContent = user.following ?? 0;

  if (statReposEl && user.public_repos) {
    statReposEl.dataset.count = String(user.public_repos);
    statReposEl.textContent = String(user.public_repos);
  }

  const labelMap = {
    live: 'Live GitHub API Connected',
    cached: 'GitHub API Synced',
    'actions-snapshot': 'GitHub Actions Synced',
    fallback: 'Verified Snapshot',
  };
  const label = labelMap[source] || 'Auto-Synced';
  const timeSuffix = syncedAt ? ` · ${formatSyncTime(syncedAt)}` : '';

  if (syncStatusEl) syncStatusEl.textContent = `${label}${timeSuffix}`;
  if (syncBadgeEl) {
    syncBadgeEl.innerHTML = `<span class="live-sync__pulse"></span><span>${escapeHtml(label)}</span>`;
  }

  const stats = computeLanguageStats(repos);
  if (langBarEl && langLegendEl) {
    langBarEl.innerHTML = stats
      .map(
        (s) =>
          `<div class="lang-bar__segment" style="width:${s.percent}%;background:${s.color}" title="${escapeHtml(s.language)}: ${s.percent}%"></div>`,
      )
      .join('');

    langLegendEl.innerHTML = stats
      .slice(0, 5)
      .map(
        (s) => `
          <span class="lang-legend__item">
            <span class="lang-legend__swatch" style="background:${s.color}"></span>
            <span>${escapeHtml(s.language)} (${s.percent}%)</span>
          </span>
        `,
      )
      .join('');
  }
}

function applySyncedPortfolio({ linkedin, github, syncedAt }) {
  currentProfile = linkedin.profile;
  currentExperiences = linkedin.experiences;
  currentEducation = linkedin.education;
  currentSkillGroups = linkedin.skillGroups;
  currentCertifications = linkedin.certifications;

  allRepos = github.repos;
  pinnedRepoNames = new Set(github.pinnedRepoNames || [...PINNED_REPO_NAMES]);

  renderEducation();
  renderExperience();
  renderSkills();
  renderCertifications();
  renderGitHubTelemetry({ ...github, syncedAt });
  renderProjects();
}

export async function autoUpdatePortfolio({ force = false } = {}) {
  const syncBtn = document.getElementById('syncNowBtn');
  if (syncBtn) {
    syncBtn.classList.add('is-syncing');
    syncBtn.disabled = true;
  }

  try {
    return await runAutoUpdate({
      force,
      onSync: applySyncedPortfolio,
    });
  } finally {
    if (syncBtn) {
      syncBtn.classList.remove('is-syncing');
      syncBtn.disabled = false;
    }
  }
}

function initThemeToggle() {
  const toggleBtn = document.getElementById('themeToggle');
  const saved = localStorage.getItem('antony_theme');
  if (saved === 'light' || saved === 'dark') {
    document.documentElement.setAttribute('data-theme', saved);
  }

  toggleBtn?.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('antony_theme', next);
  });
}

function initMobileNav() {
  const toggle = document.getElementById('navToggle');
  const links = document.getElementById('navLinks');
  if (!toggle || !links) return;

  toggle.addEventListener('click', () => {
    const open = links.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(open));
  });

  links.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      links.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
    });
  });
}

function initFiltersAndActions() {
  document.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-filter]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      currentRepoFilter = btn.dataset.filter || 'featured';
      renderProjects();
    });
  });

  const searchInput = document.getElementById('projectSearch');
  searchInput?.addEventListener('input', (e) => {
    currentRepoQuery = e.target.value;
    if (currentRepoQuery && currentRepoFilter === 'featured') {
      currentRepoFilter = 'all';
      document.querySelectorAll('[data-filter]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.filter === 'all');
      });
    }
    renderProjects();
  });

  document.querySelectorAll('[data-cert-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document
        .querySelectorAll('[data-cert-filter]')
        .forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      currentCertFilter = btn.dataset.certFilter || 'all';
      renderCertifications();
    });
  });

  const copyBtn = document.getElementById('copyEmailBtn');
  copyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(currentProfile.email);
      copyBtn.textContent = 'Copied!';
      setTimeout(() => {
        copyBtn.textContent = 'Copy Email';
      }, 2000);
    } catch {
      copyBtn.textContent = currentProfile.email;
    }
  });

  const syncBtn = document.getElementById('syncNowBtn');
  syncBtn?.addEventListener('click', () => {
    autoUpdatePortfolio({ force: true });
  });
}

async function bootstrap() {
  const yearEl = document.getElementById('footerYear');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  initThemeToggle();
  initMobileNav();
  initFiltersAndActions();

  renderEducation();
  renderExperience();
  renderSkills();
  renderCertifications();
  renderProjects();

  initNeuralCanvas();
  initTypewriter(currentProfile.roles);
  initScrollEffects();
  initCounters();
  observeReveals();
  initInteractiveSurfaces();

  window.autoUpdatePortfolio = autoUpdatePortfolio;
  await autoUpdatePortfolio({ force: false });
  startAutoUpdateLoop(autoUpdatePortfolio);
}

document.addEventListener('DOMContentLoaded', bootstrap);
