import type { RouteObject } from 'react-router';
import { BoardDemoScreen } from './screens/board-demo-screen';
import { BrowseRedirectScreen } from './screens/browse-redirect-screen';
import { BuilderScreen } from './screens/builder-screen';
import { GamesScreen } from './screens/games-screen';
import { HomeScreen } from './screens/home-screen';
import { ImportScreen } from './screens/import-screen';
import { NotFoundScreen } from './screens/not-found-screen';
import { RouteErrorScreen } from './screens/route-error-screen';
import { OnboardingScreen } from './screens/onboarding-screen';
import { PracticeScreen } from './screens/practice-screen';
import { RepertoireScreen } from './screens/repertoire-screen';
import { SettingsScreen } from './screens/settings-screen';
import { TreeScreen } from './screens/tree-screen';
import { AppLayout } from './components/app-layout';
import { paths } from './routes';

/** Every screen renders inside the shell; unknown URLs and screen render errors too. */
export const appRoutes: RouteObject[] = [
  {
    element: <AppLayout />,
    errorElement: <RouteErrorScreen />,
    children: [
      {
        errorElement: <RouteErrorScreen />,
        children: [
          { path: paths.home, element: <HomeScreen /> },
          { path: paths.onboarding, element: <OnboardingScreen /> },
          { path: paths.repertoire, element: <RepertoireScreen /> },
          { path: paths.build, element: <BuilderScreen /> },
          { path: paths.browse, element: <BrowseRedirectScreen /> },
          { path: paths.repertoireSettings, element: <RepertoireScreen /> },
          { path: paths.importInto, element: <ImportScreen /> },
          { path: paths.practice, element: <PracticeScreen /> },
          { path: paths.tree, element: <TreeScreen /> },
          { path: paths.games, element: <GamesScreen /> },
          { path: paths.settings, element: <SettingsScreen /> },
          { path: paths.boardDemo, element: <BoardDemoScreen /> },
          { path: '*', element: <NotFoundScreen /> },
        ],
      },
    ],
  },
];
