## 1. Web autofill dialog

- [x] 1.1 Add a component test for `AutofillDialog` on a gap that records requests and fails while a `POST .../moves` is sent (verify: test fails on current code)
- [x] 1.2 Remove the `/moves` pre-save and the `gapLine` prop from `AutofillDialog`, and stop passing it from `builder-view.tsx` (verify: test from 1.1 passes)
- [x] 1.3 Run `pnpm check` and prettier on touched files (verify: green)

## Workflow follow-up

- Sync specs, archive the change, push and open the PR with `/openspec:finish`.
