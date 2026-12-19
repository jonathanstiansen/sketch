# Complexity trend

![Mean cyclomatic complexity per function, Elixir and TypeScript, over time](complexity.svg)

The chart shows the mean cyclomatic complexity per function, for each language, at every commit on main. [complexity.csv](complexity.csv) has the full data per commit and language: number of functions, mean, 90th percentile, maximum, and how many functions are over the limit.

## What is measured

- **Elixir**: every `def`, `defp` and `defmacro` clause in `lib/`, scored with Credo's own `CyclomaticComplexity` calculation, so the numbers match the `mix credo --strict` gate. The limit is Credo's default of 9.
- **TypeScript**: every function, method and arrow function in `assets/js`, excluding generated code and `.d.ts` files. The score is 1 plus one for each `if`, loop, `case`, `catch`, ternary, `&&`, `||` and `??`. The limit is 10, as in the PR complexity check. That check uses lizard, which counts slightly differently, so a function can be over 10 here and still pass it. The earliest commits measure the generator's `app.js`.

Tests are not included.

## How it updates

The **Complexity trend** workflow runs on every push to main. It measures each main commit that is not in the CSV yet, then publishes the updated CSV and chart as the `complexity-trend` artifact on the workflow run. To refresh the checked-in chart, run the backfill on a branch from main and include both files in a reviewed pull request. The history before this workflow was backfilled from the first-parent history of the branch that added it.

To update it locally:

```sh
node tools/complexity/trend.ts backfill
```

`record` measures only the current working tree and stores it under `HEAD`.

## Complexity change on each PR

CI comments on every PR with the mean, p90, maximum and over-limit count for each language, base against head, and lists every function that is new or got more complex and now scores 6 or more. The same comment carries the result of the TypeScript gate (`tools/complexity/check.py`).

GitHub does not let CI comment on a PR from a fork. To post the report there, or to see it before pushing, run it locally:

```sh
node tools/complexity/report.ts            # print the report for the current branch's PR
node tools/complexity/report.ts --post     # also post or update the PR comment with your gh login
```

It compares `HEAD` with its merge base on the PR's base branch; `--base REF`, `--head REF` and `--pr NUMBER` override that. A local post replaces the CI comment's text until CI next runs, and carries only the complexity table, not the gate result.

## Complexity by Ash resource

Run `MIX_ENV=test node tools/complexity/resources.ts` from the repository root after setup. The report discovers compiled Ash resources, including embedded ones, and uses the same scorer and limits as the trend. Each resource owns one source file. If modules start sharing files, split them or switch to module-level attribution before comparing scores.

A null score means the source file has no explicit function clauses. The action and attribute counts come from Ash introspection and include defaults. They give context for declarative resources. Code in separate changes and validations contributes to the language total.

See the [maintenance review](maintenance.md) for measurements, fixes and follow-up work.
