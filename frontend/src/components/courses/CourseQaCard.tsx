import React, { useState } from 'react';
import { AiApiError, askCourseQa } from '../../api/ai';
import { useAiStatus } from '../../hooks/useAiStatus';
import { AiNotice } from '../ai/AiNotice';
import { Button, Card, Notice, Textarea } from '../ui';

export interface CourseQaCardProps {
  courseId: number;
}

const MAX_QUESTION_CHARS = 300;

export const CourseQaCard: React.FC<CourseQaCardProps> = ({ courseId }) => {
  const { status, isLoading } = useAiStatus();
  const [question, setQuestion] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isAsking, setIsAsking] = useState(false);

  if (isLoading || !status?.enabled || !status?.consented) {
    return null;
  }

  const trimmedLength = question.trim().length;

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) {
      setFieldError('Please enter a question.');
      return;
    }
    if (trimmed.length > MAX_QUESTION_CHARS) {
      setFieldError(`Question cannot exceed ${MAX_QUESTION_CHARS} characters.`);
      return;
    }

    setFieldError(null);
    setError(null);
    setAnswer(null);
    setIsAsking(true);

    try {
      const res = await askCourseQa(courseId, trimmed);
      if (res.source === 'ai' && res.text) {
        setAnswer(res.text);
      } else {
        setError(
          'AI course Q&A is unavailable right now. Please check the course materials or ask your instructor.'
        );
      }
    } catch (err: unknown) {
      if (err instanceof AiApiError && err.status === 429) {
        setError('Daily AI limit reached. Please try again tomorrow.');
      } else {
        setError(err instanceof Error ? err.message : 'Could not get an answer right now.');
      }
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <Card className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-ink">Ask about this course</h2>
        <p className="text-sm text-pencil">
          Your question and the course title, description, and learning resources are sent to the AI
          provider. Your name, email, and grades are never sent.
        </p>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
        <Textarea
          id="course-qa-question"
          label="Question"
          value={question}
          onChange={(e) => {
            setQuestion(e.target.value);
            if (fieldError) setFieldError(null);
          }}
          error={fieldError ?? undefined}
          rows={3}
          placeholder="Ask about topics covered in this course or its learning resources..."
        />

        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
          <span className="text-xs text-pencil">
            {trimmedLength} / {MAX_QUESTION_CHARS} characters
          </span>
          <Button type="submit" variant="secondary" disabled={isAsking}>
            {isAsking ? 'Asking...' : 'Ask AI'}
          </Button>
        </div>
      </form>

      {error && (
        <Notice variant="error" title="Answer unavailable">
          {error}
        </Notice>
      )}

      {answer && (
        <div className="space-y-2 pt-2 border-t border-line">
          <AiNotice />
          <p className="text-sm text-ink whitespace-pre-line">{answer}</p>
        </div>
      )}
    </Card>
  );
};
