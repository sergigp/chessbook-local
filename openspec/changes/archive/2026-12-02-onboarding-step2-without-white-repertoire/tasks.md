# Tasks

## 1. Web

- [x] 1.1 In `onboarding-screen.tsx`, replace `if (!white) return null` with a card for loading / error / no White repertoire, each with a "Finish setup" button that calls `onFinish(routes.home())`
- [x] 1.2 Test (`onboarding-screen.test.tsx`): with only a Black repertoire, Continue on step 1 shows the no-White message and "Finish setup" saves `onboarded: true`; verify `pnpm check` is green
