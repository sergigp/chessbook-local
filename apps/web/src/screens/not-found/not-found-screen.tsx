import { useNavigate, useRouteError } from 'react-router';
import { Breadcrumb } from '../../app/breadcrumb';
import { routes } from '../../app/routes';
import { Button } from '../../ui/button';
import { EmptyState } from '../../ui/empty-state';

/** Any URL the route table does not know. */
export function NotFoundScreen() {
  return (
    <>
      <Breadcrumb items={[{ label: 'Page not found' }]} />
      <EmptyState title="Page not found" description="This address does not match any page." action={<BackHome />} />
    </>
  );
}

/** `errorElement`: an error thrown while rendering a screen. */
export function RouteErrorScreen() {
  const error = useRouteError();
  return (
    <>
      <Breadcrumb items={[{ label: 'Error' }]} />
      <EmptyState
        title="Something went wrong"
        description={error instanceof Error ? error.message : 'This page could not be shown.'}
        action={<BackHome />}
      />
    </>
  );
}

function BackHome() {
  const navigate = useNavigate();
  return <Button onClick={() => void navigate(routes.home())}>Back to home</Button>;
}
