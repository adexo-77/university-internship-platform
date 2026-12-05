/**
 * TypeScript types for AI assistance status and consent API.
 */

export interface AiStatusResponse {
  enabled: boolean;
  consented: boolean;
  consent_at: string | null;
  remaining_quota: number;
  daily_limit: number;
}

export interface AiConsentPayload {
  consented: boolean;
}

export interface StudyCoachResponse {
  text: string;
  source: 'ai' | 'rule_based';
}

export interface CoverLetterResponse {
  text: string | null;
  source: 'ai' | 'unavailable';
}

export interface CourseQaResponse {
  text: string | null;
  source: 'ai' | 'unavailable';
}
