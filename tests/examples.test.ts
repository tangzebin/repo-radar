import { readFile } from "node:fs/promises";
import { describe, expect, test } from "vitest";
import { scoreRepository, type RepositorySnapshot } from "../src/index.js";

describe("examples", () => {
  test("ships an offline repository snapshot example", async () => {
    const snapshot = JSON.parse(await readFile("examples/repository-snapshot.json", "utf8")) as RepositorySnapshot;
    const report = scoreRepository(snapshot, { now: new Date("2026-06-09T00:00:00.000Z") });

    expect(report.repository.fullName).toBe("octo/repo-radar-demo");
    expect(report.score.grade).toBe("A");
    expect(report.warnings).toEqual([]);
  });
});
