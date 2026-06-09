import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { runCli } from "../src/cli.js";

describe("runCli", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("prints the package version", async () => {
    const output: string[] = [];
    vi.spyOn(console, "log").mockImplementation((value) => {
      output.push(String(value));
    });

    const exitCode = await runCli(["--version"]);

    expect(exitCode).toBe(0);
    expect(output).toEqual(["0.1.0"]);
  });

  test("scores an offline fixture without calling GitHub", async () => {
    const output: string[] = [];
    const errors: string[] = [];
    const log = vi.spyOn(console, "log").mockImplementation((value) => {
      output.push(String(value));
    });
    const error = vi.spyOn(console, "error").mockImplementation((value) => {
      errors.push(String(value));
    });

    try {
      const exitCode = await runCli(["--fixture", "examples/repository-snapshot.json", "--json"]);
      const report = JSON.parse(output.join("\n")) as {
        repository: { fullName: string };
        score: { grade: string; trend: string };
      };
      const fixture = JSON.parse(await readFile("examples/repository-snapshot.json", "utf8")) as { fullName: string };

      expect(exitCode).toBe(0);
      expect(errors).toEqual([]);
      expect(report.repository.fullName).toBe(fixture.fullName);
      expect(report.score).toMatchObject({ grade: "A", trend: "rising" });
    } finally {
      log.mockRestore();
      error.mockRestore();
    }
  });

  test("prints CSV for an offline fixture", async () => {
    const output: string[] = [];
    vi.spyOn(console, "log").mockImplementation((value) => {
      output.push(String(value));
    });

    const exitCode = await runCli(["--fixture", "examples/repository-snapshot.json", "--csv"]);

    expect(exitCode).toBe(0);
    expect(output.join("\n")).toContain("repository,score,grade,trend");
    expect(output.join("\n")).toContain("octo/repo-radar-demo,97,A,rising");
  });

  test("prints CSV for a repository list with fixture snapshots", async () => {
    const root = await mkdtemp(join(tmpdir(), "repo-radar-cli-"));
    const fixtureDir = join(root, "fixtures");
    const reposPath = join(root, "repos.txt");
    const output: string[] = [];

    vi.spyOn(console, "log").mockImplementation((value) => {
      output.push(String(value));
    });

    try {
      await mkdir(fixtureDir, { recursive: true });
      await writeFile(reposPath, "octo/repo-radar-demo\n# ignored comment\n", "utf8");
      await writeFile(
        join(fixtureDir, "octo__repo-radar-demo.json"),
        JSON.stringify({
          fullName: "octo/repo-radar-demo",
          htmlUrl: "https://github.com/octo/repo-radar-demo",
          description: "Repository analytics demo",
          stars: 1800,
          pushedAt: "2026-06-08T12:00:00.000Z",
          license: { spdxId: "MIT", name: "MIT License" },
          defaultBranch: "main",
          topics: ["github", "analytics", "open-source", "typescript"],
          archived: false,
        }),
        "utf8",
      );

      const exitCode = await runCli(["--file", reposPath, "--fixture-dir", fixtureDir, "--csv"]);

      expect(exitCode).toBe(0);
      expect(output.join("\n")).toContain("repository,score,grade,trend");
      expect(output.join("\n")).toContain("octo/repo-radar-demo,97,A,rising");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
