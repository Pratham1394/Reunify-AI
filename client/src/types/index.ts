export interface User {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'supervisor';
}

export interface Item {
  id: string;
  type: 'lost' | 'found';
  reporter_id: string;
  title: string;
  category: string;
  description: string;
  extracted_tags: string;
  image_path: string | null;
  image_alt: string;
  location_name: string;
  approximate_location?: string;
  latitude: number;
  longitude: number;
  occurred_at: string;
  status: string;
  private_attributes_question: string | null;
  has_private_verification: boolean;
  is_demo?: number;
  is_flagged?: number;
  flag_reason?: string | null;
  created_at: string;
}

export interface ExplanationFactor {
  factor: 'Description' | 'Vision' | 'Location' | 'Time';
  score: number;
  weight: number;
  detail: string;
}

export interface VerificationSummary {
  id: string;
  match_id: string;
  claimant_id: string;
  confidence: number;
  decision: 'AUTO_VERIFIED' | 'NEEDS_HUMAN_REVIEW' | 'REJECTED';
  attempt_number: number;
  status: 'PENDING_ADMIN' | 'APPROVED' | 'REJECTED';
  is_suspicious?: number;
  suspicious_reason?: string | null;
  review_notes: string | null;
  created_at: string;
}

export interface RecoveryCase {
  id: string;
  match_id: string;
  supervisor_id: string | null;
  handoff_code: string;
  pickup_location: string;
  scheduled_at: string;
  handover_confirmed_by_owner: number;
  handover_confirmed_by_staff: number;
  closed_at: string | null;
  notes: string | null;
}

export interface MatchItem {
  id: string;
  lost_item_id: string;
  found_item_id: string;
  total_score: number;
  vision_score: number;
  vision_method: string;
  description_score: number;
  time_score: number;
  location_score: number;
  explanation: ExplanationFactor[];
  status: string;
  created_at: string;
  lostItem: Item | null;
  foundItem: Item | null;
  latestVerification: VerificationSummary | null;
  recoveryCase: RecoveryCase | null;
}

export interface AgentRun {
  id: string;
  item_id: string | null;
  match_id: string | null;
  agent_name: string;
  status: 'COMPLETED' | 'WARN' | 'FAILED';
  summary: string;
  details: string;
  duration_ms: number;
  created_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  match_id: string | null;
  item_id: string | null;
  type: string;
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export interface AdminClaim {
  id: string;
  match_id: string;
  claimant_id: string;
  submitted_answer: string;
  confidence: number;
  decision: string;
  attempt_number: number;
  status: 'PENDING_ADMIN' | 'APPROVED' | 'REJECTED';
  is_suspicious?: number;
  suspicious_reason?: string | null;
  review_notes: string | null;
  total_score: number;
  match_status: string;
  claimant_name: string;
  claimant_email: string;
  lost_title: string;
  found_title: string;
  secret_question: string | null;
  created_at: string;
}

export interface DashboardData {
  stats: {
    totalLost: number;
    totalFound: number;
    activeMatches: number;
    pendingClaims: number;
    recoveredCount: number;
    verifiedRecoveries?: number;
    recoverySuccessRate?: number;
    demoItemsCount?: number;
    liveItemsCount?: number;
    flaggedItemsCount?: number;
    unreadNotifications: number;
  };
  recentItems: Item[];
  recentAgentRuns: AgentRun[];
  visionMode: 'gemini_vision' | 'perceptual_hash_rgb_fallback';
}
