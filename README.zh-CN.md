# repo-radar 中文说明

[English README](README.md)

`repo-radar` 是一个用于评估 GitHub 仓库开源健康度和趋势信号的 TypeScript CLI/SDK。它可以分析星标、近期提交、许可证、默认分支、topics、归档状态等指标，并输出人类可读报告、JSON 或 CSV。

## 安装

```bash
npm install -g repo-radar
```

本地开发：

```bash
npm install
npm run build
npm test
```

## 使用方式

```bash
repo-radar openai/openai-node
repo-radar https://github.com/vercel/next.js --json
repo-radar --fixture examples/repository-snapshot.json --csv
repo-radar --file examples/repositories.txt --fixture-dir examples/fixtures --csv
```

## 核心能力

- GitHub 仓库输入解析，支持 `owner/repo` 和 GitHub URL。
- 离线 fixture 评分，便于测试和演示。
- 批量仓库列表输入，适合生成 CSV 报表。
- 趋势标签：`rising`、`stable`、`watch`、`archived`。

更多示例：

- [真实 Demo](examples/demo/README.md)
- [GitHub Action 示例](examples/github-actions/ci.yml)
