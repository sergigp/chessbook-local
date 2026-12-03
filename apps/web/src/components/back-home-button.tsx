import { useNavigate } from 'react-router';
import { routes } from '../routes';
import { Button } from './ui/button';

/** The way out of a page that cannot be shown. */
export function BackHomeButton() {
  const navigate = useNavigate();
  return <Button onClick={() => void navigate(routes.home())}>Back to home</Button>;
}
