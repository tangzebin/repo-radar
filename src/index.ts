export interface RepositoryInput {
  owner: string;
  repo: string;
  fullName: string;
  apiUrl: string;
  htmlUrl: string;
}

export interface RepositorySnapshot {
  fullName: string;
  htmlUrl?: string;
  description?: string | null;
  stars: number;
  pushedAt: string | null;
  license: { spdxId: string; name: string } | null;
  defaultBranch: string;
  topics: string[];
  archived: boolean;
}

export interface ScoreSignal {
  id: string;
  score: number;
  weight: number;
  message: string;
}

export interface RepositoryScore {
  total: number;
  grade: "A" | "B" | "C" | "D" | "F";
  trend: "rising" | "stable" | "watch" | "archived";
}

export interface RepositoryReport {
  repository: RepositorySnapshot;
  score: RepositoryScore;
  signals: ScoreSignal[];
  warnings: string[];
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<{
  ok: boolean;
  status: number;
  statusText: string;
  json: () => Promise<unknown>;
}>;

export interface ScoreOptions {
  now?: Date;
}

export interface AnalyzeOptions extends ScoreOptions {
  fetch?: FetchLike;
  token?: string;
}

export function parseRepositoryInput(input: string): RepositoryInput {
  const trimmed = input.trim();
  const shorthand = trimmed.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  const url = trimmed.match(/^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)(?:\/.*)?$/);
  const match = shorthand ?? url;

  if (!match) {
    throw new Error("Expected a GitHub owner/repo or repository URL");
  }

  const owner = match[1] ?? "";
  const repo = match[2] ?? "";

  return {
    owner,
    repo,
    fullName: `${owner}/${repo}`,
    apiUrl: `https://api.github.com/repos/${owner}/${repo}`,
    htmlUrl: `https://github.com/${owner}/${repo}`,
  };
}

export function scoreRepository(snapshot: RepositorySnapshot, options: ScoreOptions = {}): RepositoryReport {
  const now = options.now ?? new Date();
  const daysSincePush = snapshot.pushedAt
    ? Math.floor((now.getTime() - new Date(snapshot.pushedAt).getTime()) / 86_400_000)
    : Number.POSITIVE_INFINITY;
  const signals: ScoreSignal[] = [
    {
      id: "stars",
      score: scoreStars(snapshot.stars),
      weight: 25,
      message: `${snapshot.stars.toLocaleString("en-US")} stars`,
    },
    {
      id: "recent-push",
      score: scoreRecentPush(daysSincePush),
      weight: 20,
      message: Number.isFinite(daysSincePush) ? `pushed ${daysSincePush} days ago` : "no push timestamp",
    },
    {
      id: "license",
      score: snapshot.license ? 15 : 0,
      weight: 15,
      message: snapshot.license ? snapshot.license.spdxId : "missing license",
    },
    {
      id: "default-branch",
      score: snapshot.defaultBranch ? 10 : 0,
      weight: 10,
      message: snapshot.defaultBranch || "missing default branch",
    },
    {
      id: "topics",
      score: snapshot.topics.length >= 3 ? 15 : snapshot.topics.length * 4,
      weight: 15,
      message: `${snapshot.topics.length} topics`,
    },
    {
      id: "archived",
      score: snapshot.archived ? 0 : 15,
      weight: 15,
      message: snapshot.archived ? "archived" : "active",
    },
  ];
  const total = signals.reduce((sum, signal) => sum + signal.score, 0);

  return {
    repository: snapshot,
    score: {
      total,
      grade: grade(total),
      trend: trend(snapshot, daysSincePush),
    },
    signals,
    warnings: warnings(snapshot, daysSincePush),
  };
}

export async function analyzeRepository(input: string, options: AnalyzeOptions = {}): Promise<RepositoryReport> {
  const parsed = parseRepositoryInput(input);
  const fetcher = options.fetch ?? fetch;
  const headers: Record<string, string> = {
    accept: "application/vnd.github+json",
    "user-agent": "repo-radar",
  };

  if (options.token) {
    headers.authorization = `Bearer ${options.token}`;
  }

  const response = await fetcher(parsed.apiUrl, { headers });
  if (!response.ok) {
    throw new Error(`GitHub API request failed: ${response.status} ${response.statusText}`);
  }

  return scoreRepository(normalizeSnapshot(await response.json()), options);
}

export function formatJson(report: RepositoryReport): string {
  return JSON.stringify(report, null, 2);
}

export function formatCsv(reports: RepositoryReport[]): string {
  const header = [
    "repository",
    "score",
    "grade",
    "trend",
    "stars",
    "license",
    "defaultBranch",
    "topics",
    "warnings",
  ];
  const rows = reports.map((report) =>
    [
      report.repository.fullName,
      String(report.score.total),
      report.score.grade,
      report.score.trend,
      String(report.repository.stars),
      report.repository.license?.spdxId ?? "",
      report.repository.defaultBranch,
      report.repository.topics.join(";"),
      report.warnings.join(";"),
    ].map(csvCell).join(","),
  );

  return [header.join(","), ...rows].join("\n");
}

export function formatHuman(report: RepositoryReport): string {
  const lines = [
    `repo-radar: ${report.repository.fullName} - ${report.score.total}/100 (${report.score.grade}, ${report.score.trend})`,
  ];

  if (report.repository.description) {
    lines.push(report.repository.description);
  }

  if (report.repository.htmlUrl) {
    lines.push(report.repository.htmlUrl);
  }

  lines.push("signals:");
  lines.push(...report.signals.map((signal) => `  ${signal.id}: ${signal.score}/${signal.weight} - ${signal.message}`));
  lines.push(`warnings: ${report.warnings.length > 0 ? report.warnings.join("; ") : "none"}`);

  return lines.join("\n");
}

function csvCell(value: string): string {
  if (!/[",\n\r]/.test(value)) {
    return value;
  }

  return `"${value.replaceAll('"', '""')}"`;
}

function normalizeSnapshot(value: unknown): RepositorySnapshot {
  if (!isRecord(value)) {
    throw new Error("GitHub API response must be an object");
  }

  const license = isRecord(value.license)
    ? {
        spdxId: String(value.license.spdx_id ?? value.license.spdxId ?? "NOASSERTION"),
        name: String(value.license.name ?? "Unknown license"),
      }
    : null;

  return {
    fullName: String(value.full_name ?? value.fullName),
    htmlUrl: String(value.html_url ?? value.htmlUrl ?? ""),
    description: typeof value.description === "string" ? value.description : null,
    stars: Number(value.stargazers_count ?? value.stars ?? 0),
    pushedAt: typeof value.pushed_at === "string" ? value.pushed_at : typeof value.pushedAt === "string" ? value.pushedAt : null,
    license,
    defaultBranch: String(value.default_branch ?? value.defaultBranch ?? ""),
    topics: Array.isArray(value.topics) ? value.topics.map(String) : [],
    archived: Boolean(value.archived),
  };
}

function scoreStars(stars: number): number {
  if (stars >= 10_000) return 25;
  if (stars >= 1_000) return 22;
  if (stars >= 100) return 16;
  if (stars >= 10) return 8;
  if (stars > 0) return 4;
  return 0;
}

function scoreRecentPush(daysSincePush: number): number {
  if (daysSincePush <= 7) return 20;
  if (daysSincePush <= 30) return 16;
  if (daysSincePush <= 180) return 10;
  if (daysSincePush <= 365) return 5;
  return 0;
}

function grade(total: number): RepositoryScore["grade"] {
  if (total >= 90) return "A";
  if (total >= 80) return "B";
  if (total >= 70) return "C";
  if (total >= 60) return "D";
  return "F";
}

function trend(snapshot: RepositorySnapshot, daysSincePush: number): RepositoryScore["trend"] {
  if (snapshot.archived) return "archived";
  if (daysSincePush > 365) return "watch";
  if (snapshot.stars >= 1_000 && daysSincePush <= 30) return "rising";
  return "stable";
}

function warnings(snapshot: RepositorySnapshot, daysSincePush: number): string[] {
  const result: string[] = [];
  if (snapshot.archived) result.push("Repository is archived");
  if (!snapshot.license) result.push("No license detected");
  if (!snapshot.defaultBranch) result.push("Default branch is missing");
  if (snapshot.topics.length === 0) result.push("No topics detected");
  if (daysSincePush > 365) result.push("No recent push activity in the last year");
  return result;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
