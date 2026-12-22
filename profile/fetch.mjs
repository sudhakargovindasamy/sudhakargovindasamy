import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(__dirname, 'config.json');
const outPath = path.join(__dirname, 'data', 'github.json');

const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

if (!token) {
  console.log('No GITHUB_TOKEN provided; skipping live fetch. Renderer will use existing data or clearly labeled sample data.');
  process.exit(0);
}

const query = `
query($login: String!) {
  user(login: $login) {
    login
    name
    followers { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
      totalCount
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node { name color }
          }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
    pullRequests { totalCount }
    issues { totalCount }
  }
}
`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'sudhakargovindasamy-profile-cards',
  },
  body: JSON.stringify({ query, variables: { login: config.username } }),
});

if (!res.ok) {
  console.error(`GitHub GraphQL request failed: HTTP ${res.status}`);
  process.exit(1);
}

const json = await res.json();
if (json.errors) {
  console.error('GitHub GraphQL errors:', JSON.stringify(json.errors));
  process.exit(1);
}

const user = json.data?.user;
if (!user) {
  console.error(`User "${config.username}" not found.`);
  process.exit(1);
}

const repos = user.repositories?.nodes || [];
const totalStars = repos.reduce((sum, r) => sum + (r.stargazerCount || 0), 0);

const langMap = new Map();
for (const repo of repos) {
  for (const edge of repo.languages?.edges || []) {
    const name = edge.node?.name;
    if (!name) continue;
    const prev = langMap.get(name) || { name, color: edge.node.color || '#E1141A', size: 0 };
    prev.size += edge.size || 0;
    langMap.set(name, prev);
  }
}

const languages = [...langMap.values()]
  .sort((a, b) => b.size - a.size);
const totalLangBytes = languages.reduce((s, l) => s + l.size, 0) || 1;
const languagesWithPct = languages.map((l) => ({
  ...l,
  percent: Math.round((l.size / totalLangBytes) * 1000) / 10,
}));

const calendar = user.contributionsCollection?.contributionCalendar;
const days = (calendar?.weeks || [])
  .flatMap((w) => w.contributionDays || [])
  .sort((a, b) => a.date.localeCompare(b.date));

let longestStreak = 0;
let longestStart = '';
let longestEnd = '';
let run = 0;
let runStart = '';

for (const d of days) {
  if (d.contributionCount > 0) {
    if (run === 0) runStart = d.date;
    run++;
    if (run > longestStreak) {
      longestStreak = run;
      longestStart = runStart;
      longestEnd = d.date;
    }
  } else {
    run = 0;
  }
}

let currentStreak = 0;
let currentStart = '';
let currentEnd = '';
for (let i = days.length - 1; i >= 0; i--) {
  const d = days[i];
  if (i === days.length - 1 && d.contributionCount === 0) continue; // allow today to be in progress
  if (d.contributionCount > 0) {
    if (currentStreak === 0) currentEnd = d.date;
    currentStart = d.date;
    currentStreak++;
  } else {
    break;
  }
}

const payload = {
  fetchedAt: new Date().toISOString(),
  isSample: false,
  stats: {
    commits: (user.contributionsCollection?.totalCommitContributions || 0)
      + (user.contributionsCollection?.restrictedContributionsCount || 0),
    prs: Math.max(user.contributionsCollection?.totalPullRequestContributions || 0, user.pullRequests?.totalCount || 0),
    issues: Math.max(user.contributionsCollection?.totalIssueContributions || 0, user.issues?.totalCount || 0),
    stars: totalStars,
    repos: user.repositories?.totalCount || 0,
    followers: user.followers?.totalCount || 0,
  },
  languages: languagesWithPct,
  streak: {
    totalContributions: calendar?.totalContributions || 0,
    currentStreak,
    currentStart,
    currentEnd,
    longestStreak,
    longestStart,
    longestEnd,
  },
  weeks: calendar?.weeks || [],
};

await fs.mkdir(path.dirname(outPath), { recursive: true });
await fs.writeFile(outPath, JSON.stringify(payload, null, 2));
console.log(`Fetched live GitHub stats for ${config.username}: ${payload.streak.totalContributions} contributions, ${payload.stats.repos} repos.`);
