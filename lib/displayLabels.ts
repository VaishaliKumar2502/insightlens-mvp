import type {
  ClaimKind,
  EvidenceRelationship,
  ReadinessBlocker,
  ReadinessState,
} from "./analysisSchema";

export const CLAIM_KIND_LABELS: Record<ClaimKind, string> = {
  recommendation: "Recommendation",
  conclusion: "Conclusion",
  "factual-finding": "Factual Finding",
  risk: "Risk",
  contradiction: "Contradiction",
  alternative: "Alternative",
};

export const RELATIONSHIP_LABELS: Record<EvidenceRelationship, string> = {
  "direct-support": "Direct support",
  "partial-support": "Partial support",
  contradiction: "Contradiction",
  "context-only": "Context only",
  inference: "Inference",
};

export const READINESS_LABELS: Record<ReadinessState, string> = {
  INCOMPLETE: "Incomplete",
  NOT_READY: "Not Ready",
  REVIEW_REQUIRED: "Review Required",
  EVIDENCE_COMPLETE_FOR_HUMAN_REVIEW: "Evidence Complete for Human Review",
};

export const BLOCKER_CATEGORY_LABELS: Record<ReadinessBlocker["category"], string> = {
  coverage: "Coverage",
  criterion: "Criterion",
  contradiction: "Contradiction",
  citation: "Citation",
  quality: "Source Quality",
  confirmation: "Confirmation",
};
