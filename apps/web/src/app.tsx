import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, RouterProvider, type RouteObject } from 'react-router';
import { BoardDemoScreen } from './screens/board-demo-screen';
import { BrowseScreen } from './screens/browse-screen';
import { BuilderScreen } from './screens/builder-screen';
import { GamesScreen } from './screens/games-screen';
import { HomeScreen } from './screens/home-screen';
import { ImportScreen } from './screens/import-screen';
import { NotFoundScreen, RouteErrorScreen } from './screens/not-found-screen';
import { OnboardingScreen } from './screens/onboarding-screen';
import { PracticeScreen } from './screens/practice-screen';
import { RepertoireScreen } from './screens/repertoire-screen';
import { SettingsScreen } from './screens/settings-screen';
import { ToastProvider } from './components/ui/toast';
import { AppLayout } from './components/app-layout';

/** Every screen renders inside the shell; unknown URLs and screen render errors too. */
export const appRoutes: RouteObject[] = [
  {
    element: <AppLayout />,
    errorElement: <RouteErrorScreen />,
    children: [
      {
        errorElement: <RouteErrorScreen />,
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
          { path: '*', element: <NotFoundScreen /> },
        ],
      },
    ],
  },
];

const router = createBrowserRouter(appRoutes);

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  );
}
