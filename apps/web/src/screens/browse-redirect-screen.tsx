import { Navigate, useParams } from 'react-router';
import { routes } from '../routes';

/** `/repertoires/:id/browse`: replaces the URL with `routes.tree({ repertoireId: id })`. */
export function BrowseRedirectScreen() {
  const { id = '' } = useParams();
  return <Navigate replace to={routes.tree({ repertoireId: id })} />;
}
