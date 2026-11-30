import { QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { BoardDemoScreen } from '../board/board-demo-screen';
import { BrowseScreen } from '../screens/browse/browse-screen';
import { BuilderScreen } from '../screens/builder/builder-screen';
import { GamesScreen } from '../screens/games/games-screen';
import { HomeScreen } from '../screens/home/home-screen';
import { ImportScreen } from '../screens/import/import-screen';
import { OnboardingScreen } from '../screens/onboarding/onboarding-screen';
import { PracticeScreen } from '../screens/practice/practice-screen';
import { RepertoireScreen } from '../screens/repertoire/repertoire-screen';
import { SettingsScreen } from '../screens/settings/settings-screen';
import { ToastProvider } from '../ui/toast';
import { AppLayout } from './app-layout';
import { queryClient } from './query-client';

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <HomeScreen /> },
      { path: '/onboarding', element: <OnboardingScreen /> },
      { path: '/repertoires/:id', element: <RepertoireScreen /> },
      { path: '/repertoires/:id/build', element: <BuilderScreen /> },
      { path: '/repertoires/:id/browse', element: <BrowseScreen /> },
      { path: '/repertoires/:id/settings', element: <RepertoireScreen /> },
      { path: '/repertoires/:id/import', element: <ImportScreen /> },
      { path: '/practice', element: <PracticeScreen /> },
      { path: '/games', element: <GamesScreen /> },
      { path: '/settings', element: <SettingsScreen /> },
      { path: '/dev/board', element: <BoardDemoScreen /> },
    ],
  },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  );
}
