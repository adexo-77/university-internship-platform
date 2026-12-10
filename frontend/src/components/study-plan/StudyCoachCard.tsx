import React, { useState } from 'react';
import { AiApiError, getStudyCoach } from '../../api/ai';
import { useAiStatus } from '../../hooks/useAiStatus';
import { StudyCoachResponse } from '../../types/ai';
import { AiNotice } from '../ai/AiNotice';
import { Button, Card, Notice } from '../ui';

export const StudyCoachCard: React.FC = () => {
  const { status, isLoading } = useAiStatus();
  const [note, setNote] = useState<StudyCoachResponse | null>(null);
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const enabled = status?.enabled ?? false;
  const consented = status?.consented ?? false;
  const canRequest = enabled && consented;

  const handleGetNote = async (): Promise<void> => {
    setIsFetching(true);
    setError(null);
    try {
      setNote(await getStudyCoach());
    } catch (err: unknown) {
      if (err instanceof AiApiError && err.status === 429) {
        setError('Daily AI limit reached. Please try again tomorrow.');
      } else {
        setError(err instanceof Error ? err.message : 'Could not load the coach note.');
      }
    } finally {
      setIsFetching(false);
    }
  };

  return (
    <Card className="space-y-3">
      <h2 className="text-base font-semibold text-ink">Coach note</h2>

      {isLoading ? (
        <p className="text-sm text-pencil">Checking AI availability...</p>
      ) : canRequest ? (
        <div className="space-y-3">
          <p className="text-sm text-pencil">
            Get a short AI coach note built from your study plan. Review it before use.
          </p>
          <Button onClick={() => void handleGetNote()} disabled={isFetching}>
            {isFetching ? 'Loading...' : 'Get coach note'}
          </Button>

          {error && (
            <Notice variant="error" title="Coach note unavailable">
              {error}
            </Notice>
          )}

          {note?.source === 'ai' && (
            <div className="space-y-2">
              <AiNotice />
              <p className="text-sm text-ink whitespace-pre-line">{note.text}</p>
            </div>
          )}
          {note?.source === 'rule_based' && (
            <p className="text-sm text-ink whitespace-pre-line">{note.text}</p>
          )}
        </div>
      ) : (
        <p className="text-sm text-pencil">
          {enabled
            ? 'Enable AI assistance in Account settings to get a coach note.'
            : 'AI coach notes are currently disabled by the platform administrator.'}
        </p>
      )}
    </Card>
  );
};
