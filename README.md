# repo-radar

[中文说明](README.zh-CN.md)

CLI and SDK for evaluating GitHub repository health and open-source trend signals.

**GitHub repo description:** Score GitHub repositories for OSS health using stars, recent activity, license metadata, topics, archive status, and branch hygiene.

## Install

```bash
npm install -g repo-radar
```

For local development:

```bash
npm install
npm run build
npm test
```

Requires Node.js 22 or newer. The CLI uses Node's global `fetch`; no runtime dependencies are required.

## Usage

```bash
repo-radar openai/openai-node
repo-radar https://github.com/vercel/next.js --json
repo-radar owner/repo --token "$GITHUB_TOKEN"
repo-radar --file examples/repositories.txt --fixture-dir examples/fixtures --csv
repo-radar --fixture examples/repository-snapshot.json --json
repo-radar --fixture examples/repository-snapshot.json --csv
repo-radar --version
```

Human output is concise by default:

```text
repo-radar: octo/repo-radar-demo - 97/100 (A, rising)
Repository analytics demo
https://github.com/octo/repo-radar-demo
signals:
  stars: 22/25 - 1,800 stars
  recent-push: 20/20 - pushed 1 day ago
  license: 15/15 - MIT license
  default-branch: 10/10 - main default branch
  topics: 15/15 - 4 topics
  archived: 15/15 - active repository
warnings: none
```

JSON output is designed for scripts and dashboards:

```bash
repo-radar openai/openai-node --json
```

CSV output is available for spreadsheets and portfolio comparisons:

```bash
repo-radar --fixture examples/repository-snapshot.json --csv
repo-radar --file examples/repositories.txt --fixture-dir examples/fixtures --csv
```

Offline scoring examples are included at `examples/repository-snapshot.json` for tests, demos, and documentation snippets. Use `--fixture` when you want a no-network CLI demo.

More examples:

- [Real-world demo](examples/demo/README.md)
- [GitHub Action workflow](examples/github-actions/ci.yml)

## SDK

```ts
import { analyzeRepository, scoreRepository } from "repo-radar";

const report = await analyzeRepository("openai/openai-node", {
  token: process.env.GITHUB_TOKEN,
});

const offlineReport = scoreRepository(
  {
    fullName: "octo/repo-radar-demo",
    stars: 1800,
    pushedAt: "2026-06-06T12:00:00.000Z",
    license: { spdxId: "MIT", name: "MIT License" },
    defaultBranch: "main",
    topics: ["github", "analytics", "open-source"],
    archived: false,
  },
  { now: new Date("2026-06-08T00:00:00.000Z") },
);
```

The offline fixture API is intentionally plain TypeScript data so tests can evaluate scoring without network access.

## Scoring Model

The score is weighted to 100 points:

- Stars: 25
- Recent push activity: 20
- License metadata: 15
- Default branch: 10
- Topics: 15
- Not archived: 15

Grades map to A, B, C, D, and F. Trend labels are `rising`, `stable`, `watch`, or `archived`.

## Resume Bullet

- Built `repo-radar`, a dependency-light TypeScript CLI/SDK that analyzes GitHub repositories for OSS health and discovery signals with deterministic offline scoring tests.

## Roadmap

- Add contributor and release cadence signals.
- Add optional GitHub search integration for topic-based discovery.

## License

MIT
