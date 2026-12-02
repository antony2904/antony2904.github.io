#!/usr/bin/env python3
"""Synchronize GitHub profile/repositories and official LinkedIn data exports into data/*.json."""

from __future__ import annotations

import csv
import json
import os
import re
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
LINKEDIN_IMPORT_DIR = ROOT_DIR / "linkedin-import"
GITHUB_USERNAME = os.environ.get("GITHUB_USERNAME", "antony2904")

DEFAULT_PINNED_REPOS = [
    "Online-Advertisement-Click-Prediction",
    "-road-safety-with-AI-driven-traffic-accident-analysis-and-prediction",
    "Todo_daily_check",
    "pro_1_calculator",
    "code_with.A",
    "movie-s",
]


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def fetch_json(url: str, token: str | None = None) -> dict | list:
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "antony-portfolio-auto-sync/1.0",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_pinned_repos(username: str) -> list[str]:
    """Extract pinned repository names from the public GitHub profile page."""
    try:
        req = urllib.request.Request(
            f"https://github.com/{username}",
            headers={"User-Agent": "antony-portfolio-auto-sync/1.0"},
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            html = resp.read().decode("utf-8", errors="ignore")

        pattern = re.compile(
            rf'href="/{re.escape(username)}/([^"/]+)"[^>]*class="[^"]*Link[^"]*"',
            re.IGNORECASE,
        )
        # Look inside pinned-item-list-item blocks first
        pinned_blocks = re.findall(
            r'pinned-item-list-item.*?</li\s*>',
            html,
            flags=re.DOTALL | re.IGNORECASE,
        )
        names: list[str] = []
        for block in pinned_blocks:
            match = re.search(rf'href="/{re.escape(username)}/([^"/?#]+)"', block)
            if match and match.group(1) not in names:
                names.append(match.group(1))
        if names:
            return names
        # Fallback regex if markup changed
        _ = pattern
    except Exception as exc:
        print(f"[warn] Could not scrape pinned repos from GitHub HTML: {exc}")

    return DEFAULT_PINNED_REPOS


def sync_github(username: str = GITHUB_USERNAME) -> dict:
    token = os.environ.get("GITHUB_TOKEN")
    user_raw = fetch_json(f"https://api.github.com/users/{username}", token)
    repos_raw = fetch_json(
        f"https://api.github.com/users/{username}/repos?sort=updated&per_page=100",
        token,
    )
    pinned = fetch_pinned_repos(username)
    pinned_set = set(pinned)

    repos = [
        {
            "name": r.get("name"),
            "html_url": r.get("html_url"),
            "description": r.get("description"),
            "language": r.get("language"),
            "stargazers_count": r.get("stargazers_count", 0),
            "forks_count": r.get("forks_count", 0),
            "fork": bool(r.get("fork", False)),
            "updated_at": r.get("updated_at"),
            "topics": r.get("topics", []),
        }
        for r in repos_raw
    ]

    repos.sort(
        key=lambda r: (
            1 if r["name"] in pinned_set else 0,
            r.get("updated_at") or "",
        ),
        reverse=True,
    )

    payload = {
        "lastSyncedAt": utc_now_iso(),
        "source": "github-actions-sync",
        "pinnedRepoNames": pinned,
        "user": {
            "name": user_raw.get("name") or "Antony C P",
            "login": user_raw.get("login") or username,
            "bio": user_raw.get("bio") or "Python Full Stack Developer",
            "company": user_raw.get("company"),
            "location": user_raw.get("location"),
            "public_repos": user_raw.get("public_repos", len(repos)),
            "followers": user_raw.get("followers", 0),
            "following": user_raw.get("following", 0),
            "avatar_url": user_raw.get("avatar_url"),
            "html_url": user_raw.get("html_url"),
        },
        "repos": repos,
    }

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    out_path = DATA_DIR / "github.json"
    out_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"[ok] Synced {len(repos)} GitHub repositories to {out_path}")
    return payload


def read_csv_rows(path: Path) -> list[dict[str, str]]:
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        return [
            {k.strip(): (v or "").strip() for k, v in row.items() if k}
            for row in csv.DictReader(handle)
        ]


def categorize_cert(title: str) -> str:
    lower = title.lower()
    if any(w in lower for w in ("security", "cyber", "threat", "risk")):
        return "security"
    if any(w in lower for w in ("data", "analytics", "visual", "storage")):
        return "data"
    return "fullstack"


def sync_linkedin_from_export() -> bool:
    """Merge official LinkedIn Data Export CSVs (if present) into data/linkedin.json."""
    linkedin_json_path = DATA_DIR / "linkedin.json"
    if not linkedin_json_path.exists():
        return False

    data = json.loads(linkedin_json_path.read_text(encoding="utf-8"))
    updated = False

    profile_rows = read_csv_rows(LINKEDIN_IMPORT_DIR / "Profile.csv")
    if profile_rows:
        row = profile_rows[0]
        first = row.get("First Name", "")
        last = row.get("Last Name", "")
        if first or last:
            data["profile"]["name"] = f"{first} {last}".strip()
        if row.get("Headline"):
            data["profile"]["headline"] = row["Headline"]
        if row.get("Geo Location"):
            data["profile"]["location"] = row["Geo Location"]
        updated = True

    positions_rows = read_csv_rows(LINKEDIN_IMPORT_DIR / "Positions.csv")
    if positions_rows:
        experiences = []
        for row in positions_rows:
            start = row.get("Started On", "")
            end = row.get("Finished On", "") or "Present"
            period = f"{start} – {end}".strip(" –")
            desc = row.get("Description", "")
            points = [
                line.lstrip("-• ").strip()
                for line in desc.splitlines()
                if line.strip()
            ] or ["Contributed to engineering and technical initiatives."]
            experiences.append(
                {
                    "role": row.get("Title", "Engineer"),
                    "company": row.get("Company Name", ""),
                    "type": "LinkedIn Experience",
                    "location": row.get("Location", "") or data["profile"].get("location", ""),
                    "period": period,
                    "points": points[:4],
                    "skills": [],
                }
            )
        data["experiences"] = experiences
        updated = True

    edu_rows = read_csv_rows(LINKEDIN_IMPORT_DIR / "Education.csv")
    if edu_rows:
        education = []
        for row in edu_rows:
            start = row.get("Start Date", "")
            end = row.get("End Date", "")
            period = f"{start} – {end}".strip(" –")
            education.append(
                {
                    "school": row.get("School Name", ""),
                    "degree": row.get("Degree Name", "") or row.get("Notes", ""),
                    "period": period,
                }
            )
        data["education"] = education
        updated = True

    cert_rows = read_csv_rows(LINKEDIN_IMPORT_DIR / "Certifications.csv")
    if cert_rows:
        certs = []
        for row in cert_rows:
            title = row.get("Name", "")
            if not title:
                continue
            certs.append(
                {
                    "title": title,
                    "issuer": row.get("Authority", "Issuer"),
                    "issued": row.get("Started On", ""),
                    "credentialId": row.get("License Number", "") or "Verified",
                    "category": categorize_cert(title),
                    "url": row.get("Url", "") or data["profile"].get("linkedinUrl", ""),
                }
            )
        data["certifications"] = certs
        updated = True

    skill_rows = read_csv_rows(LINKEDIN_IMPORT_DIR / "Skills.csv")
    if skill_rows:
        existing = {
            item.lower()
            for group in data.get("skillGroups", [])
            for item in group.get("items", [])
        }
        new_skills = [
            row.get("Name", "")
            for row in skill_rows
            if row.get("Name") and row["Name"].lower() not in existing
        ]
        if new_skills:
            data.setdefault("skillGroups", []).append(
                {
                    "title": "Additional LinkedIn Skills",
                    "badge": "Synced",
                    "items": new_skills[:20],
                }
            )
            updated = True

    if updated:
        data["lastUpdated"] = utc_now_iso()
        linkedin_json_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
        print(f"[ok] Updated {linkedin_json_path} from {LINKEDIN_IMPORT_DIR}")
    else:
        print("[info] No new CSV files in linkedin-import/; keeping existing data/linkedin.json")

    return updated


def main() -> None:
    try:
        sync_github()
    except urllib.error.URLError as exc:
        print(f"[warn] GitHub API sync failed: {exc}")
    sync_linkedin_from_export()


if __name__ == "__main__":
    main()
