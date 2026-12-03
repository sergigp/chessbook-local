import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import { userEvent, type UserEvent } from '@testing-library/user-event';
import type { ReactElement, ReactNode } from 'react';
import {
  createMemoryRouter,
  MemoryRouter,
  Route,
  RouterProvider,
  Routes,
  useLocation,
  type Location,
} from 'react-router';
import { appRoutes } from '../app-routes';
import { AppLayout } from '../components/app-layout';
import { ToastProvider } from '../components/ui/toast';

export interface RenderScreenOptions {
  /** initial URL, default '/' */
  readonly route?: string;
  /** route pattern the element is mounted at (gives it `useParams`), default '*' */
  readonly path?: string;
  /** render inside the app shell (top bar, breadcrumb slot); default false */
  readonly shell?: boolean;
  /** extra routes, e.g. `{ '/': <p>Home</p> }` to see where a screen navigates */
  readonly routes?: Readonly<Record<string, ReactNode>>;
}

export interface RenderedScreen extends RenderResult {
  readonly user: UserEvent;
  readonly queryClient: QueryClient;
  /** current router location: `location().pathname`, `.search` */
  location(): Location;
}

/**
 * Renders a screen with the app's providers (fresh QueryClient without retries or polling, toasts, memory router).
 * Pair with `inProcessApi()` for data. Navigation: `expect(view.location().pathname).toBe(routes.home())`.
 *
 * @example
 * const view = renderScreen(<BrowseScreen />, { route: routes.browse(id), path: '/repertoires/:id/browse' });
 * await view.user.click(await screen.findByRole('button', { name: 'Practice' }));
 */
export function renderScreen(element: ReactElement, options: RenderScreenOptions = {}): RenderedScreen {
  const queryClient = testQueryClient();
  const probe = locationProbe();
  const screenRoute = <Route path={options.path ?? '*'} element={element} />;
  const view = render(
    <Providers client={queryClient}>
      <MemoryRouter initialEntries={[options.route ?? '/']}>
        <probe.Probe />
        <Routes>
          {options.shell ? <Route element={<AppLayout />}>{screenRoute}</Route> : screenRoute}
          {Object.entries(options.routes ?? {}).map(([path, routeElement]) => (
            <Route key={path} path={path} element={routeElement} />
          ))}
        </Routes>
      </MemoryRouter>
    </Providers>,
  );
  return { ...view, user: userEvent.setup(), queryClient, location: probe.current };
}

/**
 * Renders the whole app (shell + every route, as in production) at `route`.
 *
 * @example renderApp('/foo'); expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeDefined();
 */
export function renderApp(route = '/'): RenderedScreen {
  const queryClient = testQueryClient();
  const router = createMemoryRouter(appRoutes, { initialEntries: [route] });
  const view = render(
    <Providers client={queryClient}>
      <RouterProvider router={router} />
    </Providers>,
  );
  return { ...view, user: userEvent.setup(), queryClient, location: () => router.state.location };
}

function Providers({ client, children }: { readonly client: QueryClient; readonly children: ReactNode }) {
  return (
    <QueryClientProvider client={client}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  );
}

/**
 * Retries and polling off: a query's own `refetchInterval` would otherwise win over the defaults, so it is forced off
 * here. Polling delays are pure functions tested in `lib/`; a test that needs fresh data refetches it explicitly.
 */
function testQueryClient(): QueryClient {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const withDefaults = client.defaultQueryOptions.bind(client);
  client.defaultQueryOptions = (options) => ({ ...withDefaults(options), refetchInterval: false });
  return client;
}

function locationProbe(): { Probe: () => null; current(): Location } {
  let latest: Location | undefined;
  return {
    Probe: function LocationProbe() {
      latest = useLocation();
      return null;
    },
    current: () => {
      if (!latest) throw new Error('screen not rendered');
      return latest;
    },
  };
}
