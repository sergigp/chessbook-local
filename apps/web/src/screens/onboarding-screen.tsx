import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { Uci } from '@chessbook/domain/chess/uci';
import { Breadcrumb } from '../components/breadcrumb';
import { routes } from '../routes';
import { useSettings, useUpdateSettings } from '../queries/settings';
import { plural } from '../lib/repertoire-format';
import { RatingFields, type RatingValue } from '../components/repertoire/rating-fields';
import { useRepertoireOverview, useRepertoires } from '../queries/repertoires';
import { Button } from '../components/ui/button';
import { useToast } from '../components/ui/toast';
import { BuilderView } from '../components/builder/builder-view';
import styles from './onboarding-screen.module.css';

/** Own moves to add in the guided builder before suggesting practice. */
export const FIRST_MOVES_TARGET = 4;

type Step = 'rating' | 'build';

/** `/onboarding`: rating → "Let's add your first move" (guided White builder) → practice or home. */
export function OnboardingScreen() {
  const [step, setStep] = useState<Step>('rating');
  const navigate = useNavigate();
  const { settings } = useSettings();
  const update = useUpdateSettings();
  const toast = useToast();
  const [rating, setRating] = useState<RatingValue | undefined>(undefined);
  const value = rating ?? settings;

  const finish = (to: string) =>
    update.mutate({ onboarded: true }, { onSettled: () => void navigate(to, { replace: true }) });

  return (
    <>
      <Breadcrumb
        items={[{ label: 'Getting started' }, { label: step === 'rating' ? 'Step 1 of 2' : 'Step 2 of 2' }]}
      />
      {step === 'rating' ? (
        <div className={styles.center}>
          <div className={styles.card}>
            <p className={styles.step}>Step 1 of 2</p>
            <h1 className={styles.title}>What’s your rating?</h1>
            <p className={styles.lead}>
              Your repertoire is built from games of players at your level, so the moves you prepare are the ones you
              will actually face.
            </p>
            <RatingFields
              value={value}
              chesscomUsername={settings.chesscomUsername}
              onChange={(patch) => setRating({ ...value, ...patch })}
            />
            <div className={styles.actions}>
              <Button variant="ghost" onClick={() => finish(routes.home())}>
                Skip setup
              </Button>
              <Button
                variant="primary"
                size="lg"
                loading={update.isPending}
                onClick={() => {
                  setRating(value);
                  update.mutate(
                    { rating: value.rating, ratingSystem: value.ratingSystem, timeControl: value.timeControl },
                    {
                      onSuccess: () => setStep('build'),
                      onError: (error) => toast.show(error.message, { tone: 'danger' }),
                    },
                  );
                }}
              >
                Continue
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <GuidedBuilder onFinish={finish} />
      )}
    </>
  );
}

function GuidedBuilder({ onFinish }: { readonly onFinish: (to: string) => void }) {
  const repertoires = useRepertoires();
  const white = repertoires.data?.find((repertoire) => repertoire.side === 'white');
  const [line, setLine] = useState<Uci[]>([]);
  const [added, setAdded] = useState(0);
  const overview = useRepertoireOverview(white?.id ?? '');
  if (!white) {
    const message = repertoires.isPending
      ? 'Loading your repertoires…'
      : repertoires.isError
        ? 'Your repertoires could not be loaded.'
        : 'You have no White repertoire yet. Create one from home to start building.';
    return (
      <div className={styles.center}>
        <div className={styles.card}>
          <p className={styles.step}>Step 2 of 2</p>
          <h1 className={styles.title}>Let’s add your first move</h1>
          <p className={styles.lead}>{message}</p>
          <div className={styles.actions}>
            <Button variant="primary" size="lg" onClick={() => onFinish(routes.home())}>
              Finish setup
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const reached = added >= FIRST_MOVES_TARGET;
  return (
    <BuilderView
      repertoireId={white.id}
      side="white"
      line={line}
      onNavigate={setLine}
      threshold={overview.data?.threshold}
      tools={false}
      title={added === 0 ? 'Let’s add your first move' : undefined}
      onSaved={() => setAdded((count) => count + 1)}
      intro={
        <div className={styles.intro} data-reached={reached || undefined}>
          <div
            className={styles.pips}
            aria-label={`${Math.min(added, FIRST_MOVES_TARGET)} of ${FIRST_MOVES_TARGET} moves added`}
          >
            {Array.from({ length: FIRST_MOVES_TARGET }, (_, index) => (
              <span key={index} data-on={index < added || undefined} />
            ))}
          </div>
          <p>
            {reached
              ? 'Nice start. Practise these moves now so they stick, or keep adding more.'
              : added === 0
                ? 'Start your White repertoire. Pick a move from the list or play it on the board, we answer with your opponents’ most common reply.'
                : `${plural(added, 'move')} added, ${FIRST_MOVES_TARGET - added} to go. Answer your opponent’s reply.`}
          </p>
        </div>
      }
      footer={
        <div className={styles.footer}>
          <Button variant="ghost" onClick={() => onFinish(routes.home())}>
            {added === 0 ? 'Skip' : 'Finish'}
          </Button>
          <Button
            variant={reached ? 'primary' : 'secondary'}
            disabled={added === 0}
            onClick={() => onFinish(routes.practice())}
          >
            Practice what you’ve added
          </Button>
        </div>
      }
    />
  );
}
