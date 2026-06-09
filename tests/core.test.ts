import { describe, expect, test } from "vitest";
import {
  analyzeRepository,
  formatCsv,
  formatHuman,
  formatJson,
  parseRepositoryInput,
  scoreRepository,
  type FetchLike,
  type RepositorySnapshot,
} from "../src/index.js";

const now = new Date("2026-06-08T00:00:00.000Z");

describe("parseRepositoryInput", () => {
  test("accepts owner/repo shorthand and GitHub URLs", () => {
    expect(parseRepositoryInput("openai/openai-node")).toEqual({
      owner: "openai",
      repo: "openai-node",
      fullName: "openai/openai-node",
      apiUrl: "https://api.github.com/repos/openai/openai-node",
      htmlUrl: "https://github.com/openai/openai-node",
    });

    expect(parseRepositoryInput("https://github.com/vercel/next.js/issues/1")).toMatchObject({
      owner: "vercel",
      repo: "next.js",
      fullName: "vercel/next.js",
    });
  });

  test("rejects inputs that are not GitHub repositories", () => {
    expect(() => parseRepositoryInput("https://gitlab.com/owner/repo")).toThrow(
      "Expected a GitHub owner/repo or repository URL",
    );
    expect(() => parseRepositoryInput("owner-only")).toThrow(
      "Expected a GitHub owner/repo or repository URL",
    );
  });
});

describe("scoreRepository", () => {
  test("scores a healthy repository from an offline fixture", () => {
    const fixture: RepositorySnapshot = {
      fullName: "octo/repo-radar-demo",
      htmlUrl: "https://github.com/octo/repo-radar-demo",
      description: "Repository analytics demo",
      stars: 1800,
      pushedAt: "2026-06-06T12:00:00.000Z",
      license: { spdxId: "MIT", name: "MIT License" },
      defaultBranch: "main",
      topics: ["github", "analytics", "open-source", "typescript"],
      archived: false,
    };

    const report = scoreRepository(fixture, { now });

    expect(report.repository).toMatchObject({
      fullName: "octo/repo-radar-demo",
      archived: false,
    });
    expect(report.score).toEqual({
      total: 97,
      grade: "A",
      trend: "rising",
    });
    expect(report.signals.map((signal) => [signal.id, signal.score, signal.weight])).toEqual([
      ["stars", 22, 25],
      ["recent-push", 20, 20],
      ["license", 15, 15],
      ["default-branch", 10, 10],
      ["topics", 15, 15],
      ["archived", 15, 15],
    ]);
    expect(report.warnings).toEqual([]);
  });

  test("surfaces risks for stale, archived, and under-documented repositories", () => {
    const report = scoreRepository(
      {
        fullName: "octo/quiet-project",
        stars: 12,
        pushedAt: "2023-01-01T00:00:00.000Z",
        license: null,
        defaultBranch: "",
        topics: [],
        archived: true,
      },
      { now },
    );

    expect(report.score).toEqual({
      total: 8,
      grade: "F",
      trend: "archived",
    });
    expect(report.warnings).toEqual([
      "Repository is archived",
      "No license detected",
      "Default branch is missing",
      "No topics detected",
      "No recent push activity in the last year",
    ]);
  });

  test("uses stable and watch trend labels for active repositories", () => {
    const stable = scoreRepository(
      {
        fullName: "octo/useful-library",
        stars: 250,
        pushedAt: "2026-06-05T00:00:00.000Z",
        license: { spdxId: "BSD-3-Clause", name: "BSD 3-Clause License" },
        defaultBranch: "main",
        topics: ["cli", "github", "analytics"],
        archived: false,
      },
      { now },
    );
    const watch = scoreRepository(
      {
        fullName: "octo/needs-attention",
        stars: 5,
        pushedAt: "2024-01-01T00:00:00.000Z",
        license: { spdxId: "MIT", name: "MIT License" },
        defaultBranch: "main",
        topics: ["github"],
        archived: false,
      },
      { now },
    );

    expect(stable.score.trend).toBe("stable");
    expect(watch.score.trend).toBe("watch");
  });
});

describe("analyzeRepository", () => {
  test("fetches GitHub metadata, normalizes it, and scores the report", async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    const fetcher: FetchLike = async (url, init) => {
      requests.push({ url: String(url), init });

      return {
        ok: true,
        status: 200,
        statusText: "OK",
        json: async () => ({
          full_name: "openai/openai-node",
          html_url: "https://github.com/openai/openai-node",
          description: "Official JavaScript / TypeScript library for the OpenAI API",
          stargazers_count: 9500,
          pushed_at: "2026-06-07T00:00:00.000Z",
          license: { spdx_id: "Apache-2.0", name: "Apache License 2.0" },
          default_branch: "master",
          topics: ["openai", "sdk", "typescript"],
          archived: false,
        }),
      };
    };

    const report = await analyzeRepository("https://github.com/openai/openai-node", {
      fetch: fetcher,
      now,
      token: "ghp_example",
    });

    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      url: "https://api.github.com/repos/openai/openai-node",
    });
    expect(requests[0]?.init?.headers).toMatchObject({
      accept: "application/vnd.github+json",
      authorization: "Bearer ghp_example",
      "user-agent": "repo-radar",
    });
    expect(report.repository.fullName).toBe("openai/openai-node");
    expect(report.score).toEqual({
      total: 97,
      grade: "A",
      trend: "rising",
    });
  });
});

describe("formatters", () => {
  test("renders concise JSON and human reports", () => {
    const report = scoreRepository(
      {
        fullName: "octo/repo-radar-demo",
        stars: 1800,
        pushedAt: "2026-06-06T12:00:00.000Z",
        license: { spdxId: "MIT", name: "MIT License" },
        defaultBranch: "main",
        topics: ["github", "analytics", "open-source"],
        archived: false,
      },
      { now },
    );

    expect(JSON.parse(formatJson(report))).toMatchObject({
      repository: { fullName: "octo/repo-radar-demo" },
      score: { total: 97, grade: "A", trend: "rising" },
    });

    const human = formatHuman(report);
    expect(human).toContain("repo-radar: octo/repo-radar-demo - 97/100 (A, rising)");
    expect(human).toContain("stars: 22/25 - 1,800 stars");
    expect(human).toContain("warnings: none");
    expect(formatCsv([report])).toBe(
      [
        "repository,score,grade,trend,stars,license,defaultBranch,topics,warnings",
        "octo/repo-radar-demo,97,A,rising,1800,MIT,main,github;analytics;open-source,",
      ].join("\n"),
    );
  });
});
