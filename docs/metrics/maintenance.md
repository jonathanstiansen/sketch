# Canvas maintenance review

The main correctness risk was losing work during clipboard operations. Cut now checks the complete selection against the paste limit before it writes or erases anything. Shape copies and undo also retain the label position.

## Measurements

Run `MIX_ENV=test node tools/complexity/resources.ts` to repeat the [trend measurements](README.md). The baseline includes the stack and the clipboard limit fix. Tests, generated code and tools are outside the production scores.

| Production code | Functions | Mean | p90 | Maximum | Over limit |
| --- | ---: | ---: | ---: | ---: | ---: |
| Elixir before and after | 631 | 1.44 | 3 | 9 | 0 |
| TypeScript before | 785 | 2.04 | 4 | 11 | 3 |
| TypeScript after | 785 | 2.05 | 4 | 10 | 0 |

The TypeScript mean rose by 0.01. Shared shape checks removed duplicated branches from preview and history parsing. Clipboard validation now checks point bounds and label offsets separately. The largest functions got smaller while the new validation added decisions elsewhere.

| Ash resource | Attributes | Actions | Explicit clauses | Mean | p90 | Maximum |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Board | 2 | 3 | 0 | — | — | — |
| Element | 25 | 9 | 4 | 1 | 1 | 1 |
| Point (embedded) | 2 | 4 | 0 | — | — | — |

These resource scores stayed the same. The low score for Element hides work delegated to the shape validation and binding modules. The point validator scores 8 and its atomic counterpart scores 6. Review those together when changing geometry.

## Verified fixes and rollout

- A direct insert of an unknown kind succeeded before the change. PostgreSQL now rejects it with `kind_known`, generated from the same registry as Ash. Before deployment, compare `SELECT kind, count(*) FROM elements GROUP BY kind` with `Sketch.Canvas.Kinds.ids/0`. Investigate unexpected rows before migrating. The migration validates existing data and can block writes during the scan. Expand the constraint before deploying a writer for a new kind.
- The editor stopped accepting supplementary Unicode characters halfway through the allowed length. The browser test fills the entire code-point allowance and inserts before the last character. It checks that the suffix survives and another viewer sees the saved text.
- A handle grabbed off-centre could miss the highlight inside the snap margin. The preview now uses the endpoint used for the commit.
- A zero join batch could stall the load generator. Invalid options now fail before clearing the previous result file.

## Next changes in priority order

1. **Protect concurrent undo.** In `assets/js/hooks/mutations.ts`, reproduce a group replay with one stale member. Compare the surviving IDs with the next redo entry. Keep only successful changes in that entry, surface partial completion and test with two viewers erasing different members. Preserve the existing per-element write semantics.
2. **Bound preview bookkeeping.** In `RemotePreviews`, measure retained sequence and cancellation keys after repeated commits, cancellations and erasures. Associate entries with their base version and release obsolete entries when a newer version arrives. Replay delayed messages before and after cleanup to prove a cancelled drag cannot reappear. Keep deletion protection intact.
3. **Reconcile binding constraints with ADR 0016.** The foreign key clears the target on direct deletion and can leave anchor coordinates behind. Test direct deletion and the Ash freeze path separately. Decide whether to clear all three columns together or document the fallback. Check existing rows before tightening any constraint.
4. **Make complexity feedback consistent.** The trend, lizard and ESLint count different branches. Run the proposed production-only ESLint limit of 10 on current sources and a deliberately failing fixture. Obtain the enforcement review required by the architecture guide before enabling it. Keep the current PR comparison and Credo gates.
5. **Test the metric itself.** Add fixtures for an expression-bodied arrow with a top-level ternary and a callback returning another function. The current visitor starts at the children of the body and can miss its root. Version any scoring change or regenerate comparable history before interpreting the trend. Treat an unreadable source tree or a parse failure as an explicit measurement error.
