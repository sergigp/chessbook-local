import { BackHomeButton } from '../components/back-home-button';
import { Breadcrumb } from '../components/breadcrumb';
import { EmptyState } from '../components/ui/empty-state';

/** Any URL the route table does not know. */
export function NotFoundScreen() {
  return (
    <>
      <Breadcrumb items={[{ label: 'Page not found' }]} />
      <EmptyState
        title="Page not found"
        description="This address does not match any page."
        action={<BackHomeButton />}
      />
    </>
  );
}
