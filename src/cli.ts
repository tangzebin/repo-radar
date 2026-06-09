#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import {
  analyzeRepository,
  formatCsv,
  formatHuman,
  formatJson,
  scoreRepository,
  type RepositorySnapshot,
} from "./index.js";

const VERSION = "0.1.0";

export async function runCli(argv = process.argv.slice(2)): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      csv: { type: "boolean" },
      file: { type: "string" },
      fixture: { type: "string", short: "f" },
      "fixture-dir": { type: "string" },
      json: { type: "boolean", short: "j" },
      token: { type: "string" },
      version: { type: "boolean", short: "v" },
    },
  });

  if (values.version) {
    console.log(VERSION);
    return 0;
  }

  if (values.help) {
    console.log(helpText());
    return 0;
  }

  const [repository] = positionals;
  if (!repository && !values.fixture && !values.file) {
    console.error("Usage: repo-radar <owner/repo|github-url> [--json|--csv] [--token ghp_...]");
    return 2;
  }

  const reports = await loadReports({
    file: values.file,
    fixture: values.fixture,
    fixtureDir: values["fixture-dir"],
    repository,
    token: values.token ?? process.env.GITHUB_TOKEN,
  });
  console.log(
    values.csv
      ? formatCsv(reports)
      : values.json
        ? reports.length === 1
          ? formatJson(reports[0])
          : JSON.stringify(reports, null, 2)
        : reports.map(formatHuman).join("\n\n"),
  );

  return reports.every((report) => report.score.total >= 60) ? 0 : 1;
}

function helpText(): string {
  return [
    "repo-radar",
    "",
    "Score GitHub repositories for open-source health and trend signals.",
    "",
    "Usage:",
    "  repo-radar <owner/repo|github-url> [--json|--csv]",
    "  repo-radar --file repos.txt [--json|--csv] [--fixture-dir snapshots]",
    "  repo-radar --fixture repository-snapshot.json [--json|--csv]",
    "",
    "Options:",
    "      --csv             Print CSV report",
    "      --file <file>     Read repositories from a newline-delimited file",
    "  -f, --fixture <file>  Score an offline RepositorySnapshot JSON file",
    "      --fixture-dir <d> Load batch snapshots from <owner>__<repo>.json files",
    "  -j, --json           Print JSON report",
    "      --token <t>      GitHub token; defaults to GITHUB_TOKEN",
    "  -v, --version        Print version",
    "  -h, --help           Show this help",
  ].join("\n");
}

async function loadReports(options: {
  file?: string;
  fixture?: string;
  fixtureDir?: string;
  repository?: string;
  token?: string;
}) {
  if (options.fixture) {
    return [scoreRepository(JSON.parse(await readFile(options.fixture, "utf8")) as RepositorySnapshot)];
  }

  if (options.file) {
    const repositories = (await readFile(options.file, "utf8"))
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"));

    if (repositories.length === 0) {
      throw new Error(`No repositories found in ${options.file}`);
    }

    const reports = [];
    for (const repository of repositories) {
      if (options.fixtureDir) {
        const snapshotPath = join(options.fixtureDir, `${repository.replace("/", "__")}.json`);
        reports.push(scoreRepository(JSON.parse(await readFile(snapshotPath, "utf8")) as RepositorySnapshot));
      } else {
        reports.push(await analyzeRepository(repository, { token: options.token }));
      }
    }

    return reports;
  }

  return [await analyzeRepository(options.repository as string, { token: options.token })];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`repo-radar: ${message}`);
      process.exitCode = 2;
    });
}
