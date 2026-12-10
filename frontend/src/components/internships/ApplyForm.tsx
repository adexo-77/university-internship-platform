import React, { useState } from 'react';
import { AiApiError, getCoverLetter } from '../../api/ai';
import { AiNotice } from '../ai/AiNotice';
import { useAiStatus } from '../../hooks/useAiStatus';
import { Button, ConfirmModal, ErrorMessage, Notice, Textarea } from '../ui';

export interface ApplyFormProps {
  internshipId: number;
  onSubmit: (coverLetter: string) => Promise<void>;
  isSubmitting?: boolean;
  error?: string | null;
}

export const ApplyForm: React.FC<ApplyFormProps> = ({
  internshipId,
  onSubmit,
  isSubmitting = false,
  error = null,
}) => {
  const { status } = useAiStatus();
  const [coverLetter, setCoverLetter] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [isDrafting, setIsDrafting] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<string | null>(null);
  const [draftApplied, setDraftApplied] = useState(false);

  const canDraft = (status?.enabled ?? false) && (status?.consented ?? false);

  const applyDraft = (text: string): void => {
    setCoverLetter(text);
    setDraftApplied(true);
    setPendingDraft(null);
  };

  const handleDraft = async (): Promise<void> => {
    setAiError(null);
    setIsDrafting(true);
    try {
      const res = await getCoverLetter(internshipId);
      if (res.source === 'ai' && res.text) {
        if (coverLetter.trim()) {
          setPendingDraft(res.text);
        } else {
          applyDraft(res.text);
        }
      } else {
        setAiError('AI draft is unavailable right now. Your cover letter is unchanged.');
      }
    } catch (err: unknown) {
      if (err instanceof AiApiError && err.status === 429) {
        setAiError('Daily AI limit reached. Please try again tomorrow.');
      } else {
        setAiError(err instanceof Error ? err.message : 'Could not draft with AI.');
      }
    } finally {
      setIsDrafting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = coverLetter.trim();
    if (!trimmed) {
      setFieldError('Cover letter is required.');
      return;
    }
    if (trimmed.length > 5000) {
      setFieldError('Cover letter cannot exceed 5000 characters.');
      return;
    }
    setFieldError(null);
    await onSubmit(trimmed);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-xl" noValidate>
      {error && <ErrorMessage whatHappened="Could not submit application." howToFix={error} />}

      <Textarea
        id="apply-cover-letter"
        label="Cover letter"
        value={coverLetter}
        onChange={(e) => {
          setCoverLetter(e.target.value);
          setDraftApplied(false);
          if (fieldError) setFieldError(null);
        }}
        error={fieldError ?? undefined}
        required
        rows={6}
        placeholder="Explain why you are interested in this position and how your skills match the requirements..."
      />

      {canDraft && (
        <div className="space-y-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => void handleDraft()}
            disabled={isDrafting}
          >
            {isDrafting ? 'Drafting...' : 'Draft with AI'}
          </Button>
          {draftApplied && <AiNotice />}
        </div>
      )}

      {aiError && (
        <Notice variant="error" title="AI draft unavailable">
          {aiError}
        </Notice>
      )}

      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 pt-1">
        <span className="text-xs text-pencil order-2 sm:order-1">
          {coverLetter.trim().length} / 5000 characters
        </span>
        <Button
          type="submit"
          variant="primary"
          disabled={isSubmitting}
          className="w-full sm:w-auto order-1 sm:order-2"
        >
          {isSubmitting ? 'Submitting...' : 'Submit application'}
        </Button>
      </div>

      <ConfirmModal
        isOpen={pendingDraft !== null}
        title="Replace cover letter"
        message="This will replace your current cover letter with the AI draft. You can edit it before submitting."
        confirmLabel="Use draft"
        confirmVariant="primary"
        onClose={() => setPendingDraft(null)}
        onConfirm={() => {
          if (pendingDraft) applyDraft(pendingDraft);
        }}
      />
    </form>
  );
};
