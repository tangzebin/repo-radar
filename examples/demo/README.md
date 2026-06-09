# Demo: Offline Repository Score

Score the included fixture without a network call:

```bash
npm run build
node dist/cli.js --fixture examples/repository-snapshot.json
node dist/cli.js --fixture examples/repository-snapshot.json --csv
node dist/cli.js --file examples/repositories.txt --fixture-dir examples/fixtures --csv
```

The fixture scores as an active, licensed, recently maintained repository with strong topic metadata. Batch CSV output is useful for portfolio comparisons and due-diligence spreadsheets.
