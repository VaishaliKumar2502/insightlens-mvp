import { z } from "zod";
import type {
  CoverageManifest,
  DocumentKind,
  ExtractionConfidence,
  ExtractionMethod,
  SegmentLocation,
  SegmentState,
  UnitState,
} from "./documentSegments";

export const priorityLevelSchema = z.enum(["High", "Medium", "Low"]);
export type PriorityLevel = z.infer<typeof priorityLevelSchema>;

export const evidenceRelationshipSchema = z.enum([
  "direct-support",
  "partial-support",
  "contradiction",
  "context-only",
  "inference",
]);
export type EvidenceRelationship = z.infer<typeof evidenceRelationshipSchema>;
export const EVIDENCE_RELATIONSHIPS = evidenceRelationshipSchema.options;

export const claimStatusSchema = z.enum([
  "source-linked",
  "partially-linked",
  "inference",
  "unsupported",
  "evidence-missing",
]);
export type ClaimStatus = z.infer<typeof claimStatusSchema>;

export const claimKindSchema = z.enum([
  "recommendation",
  "conclusion",
  "factual-finding",
  "risk",
  "contradiction",
  "alternative",
]);
export type ClaimKind = z.infer<typeof claimKindSchema>;

export const chunkClaimKindSchema = z.enum([
  "factual-finding",
  "risk",
  "contradiction",
  "alternative",
]);

export const questionAnswerStatusSchema = z.enum([
  "answered",
  "partially answered",
  "insufficient evidence",
  "conflicting evidence",
]);
export type QuestionAnswerStatus = z.infer<typeof questionAnswerStatusSchema>;
export const QUESTION_STATUSES = questionAnswerStatusSchema.options;

export const readinessStateSchema = z.enum([
  "INCOMPLETE",
  "NOT_READY",
  "REVIEW_REQUIRED",
  "EVIDENCE_COMPLETE_FOR_HUMAN_REVIEW",
]);
export type ReadinessState = z.infer<typeof readinessStateSchema>;

export const criterionCoverageStatusSchema = z.enum([
  "covered",
  "partially-supported",
  "unsupported",
  "conflicting",
  "unconfirmed-suggestion",
]);
export type CriterionCoverageStatus = z.infer<typeof criterionCoverageStatusSchema>;

export const readinessBlockerCategorySchema = z.enum([
  "coverage",
  "criterion",
  "contradiction",
  "citation",
  "quality",
  "confirmation",
]);
export type ReadinessBlockerCategory = z.infer<typeof readinessBlockerCategorySchema>;

export const questionIdSchema = z.string().regex(/^Q-[1-9]\d*$/, "Invalid question ID");

export const segmentLocationSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("pdf-page"),
    page: z.number().int().positive(),
    totalPages: z.number().int().positive(),
  }),
  z.strictObject({
    kind: z.literal("docx-paragraph"),
    paragraphIndex: z.number().int().min(0),
    sectionIndex: z.number().int().min(0),
  }),
  z.strictObject({
    kind: z.literal("txt-paragraph"),
    paragraphIndex: z.number().int().min(0),
    lineStart: z.number().int().positive(),
    lineEnd: z.number().int().positive(),
  }),
  z.strictObject({
    kind: z.literal("txt-line"),
    lineNumber: z.number().int().positive(),
  }),
]) satisfies z.ZodType<SegmentLocation>;

export const evidenceCitationSchema = z.strictObject({
  documentId: z.string().min(1),
  filename: z.string().min(1),
  segmentId: z.string().min(1),
  location: segmentLocationSchema,
  quotation: z.string().min(1),
  relationship: evidenceRelationshipSchema,
});

export const evidenceReferenceSchema = z.strictObject({
  documentId: z.string().min(1),
  filename: z.string().min(1),
  segmentId: z.string().min(1),
  location: segmentLocationSchema.nullable(),
  locationLabel: z.string().min(1),
  quotation: z.string().min(1),
  relationship: evidenceRelationshipSchema,
  validation: z.enum(["valid", "invalid"]),
  invalidReason: z.string().optional(),
});
export type EvidenceReference = z.infer<typeof evidenceReferenceSchema>;

const claimCoreSchema = z.strictObject({
  claimId: z.string().min(1),
  text: z.string().min(1),
  detail: z.string(),
  status: claimStatusSchema,
  severity: priorityLevelSchema.optional(),
  priority: priorityLevelSchema.optional(),
});

export const chunkClaimSchema = claimCoreSchema.extend({
  kind: chunkClaimKindSchema,
  evidence: z.array(evidenceCitationSchema),
});
export type ChunkClaim = z.infer<typeof chunkClaimSchema>;

export const rawClaimSchema = claimCoreSchema.extend({
  kind: claimKindSchema,
  evidence: z.array(evidenceCitationSchema),
});
export type RawClaim = z.infer<typeof rawClaimSchema>;

export const structuredClaimSchema = claimCoreSchema.extend({
  kind: claimKindSchema,
  evidence: z.array(evidenceReferenceSchema),
  hasInvalidCitations: z.boolean(),
});
export type StructuredClaim = z.infer<typeof structuredClaimSchema>;

export const decisionValidationSchema = z.strictObject({
  isValid: z.boolean(),
  reason: z.string(),
  suggestion: z.string(),
});

export const decisionBriefSchema = z.strictObject({
  finalDecision: z.string().min(1),
  rationale: z.string(),
  evidenceSummary: z.string(),
  riskSummary: z.string(),
  nextBestAction: z.string(),
});

export const criterionCoverageSchema = z.strictObject({
  questionId: questionIdSchema,
  criterion: z.string().min(1),
  isSuggestion: z.boolean(),
  status: criterionCoverageStatusSchema,
  supportingEvidence: z.array(evidenceReferenceSchema),
  invalidCitationCount: z.number().int().min(0),
});
export type CriterionCoverage = z.infer<typeof criterionCoverageSchema>;

export const evidenceCoverageSchema = z.strictObject({
  explicitCriteriaCount: z.number().int().min(0),
  coveredCriteriaCount: z.number().int().min(0),
  coveragePercent: z.number().int().min(0).max(100),
  formula: z.string().min(1),
  coveredRule: z.string().min(1),
  criteria: z.array(criterionCoverageSchema),
});

export const readinessBlockerSchema = z.strictObject({
  id: z.string().min(1),
  category: readinessBlockerCategorySchema,
  message: z.string().min(1),
  resolution: z.string().min(1),
  questionId: questionIdSchema.optional(),
  filename: z.string().optional(),
  locationLabel: z.string().optional(),
  evidence: z.array(evidenceReferenceSchema),
});
export type ReadinessBlocker = z.infer<typeof readinessBlockerSchema>;

export type EvidenceCoverage = z.infer<typeof evidenceCoverageSchema>;

export const researchReadinessSchema = z.strictObject({
  state: readinessStateSchema,
  canProceedToHumanReview: z.boolean(),
  evidenceCoverage: evidenceCoverageSchema,
  blockers: z.array(readinessBlockerSchema),
  summary: z.string().min(1),
  calibration: z.strictObject({
    calibratedCorrectnessProbabilityAvailable: z.literal(false),
    note: z.string().min(1),
  }),
});
export type ResearchReadiness = z.infer<typeof researchReadinessSchema>;

export const decisionQuestionSchema = z.strictObject({
  id: questionIdSchema,
  sourceField: z.enum(["description", "goal", "constraints", "preferences", "criteria"]),
  text: z.string().min(1),
});
export type DecisionQuestion = z.infer<typeof decisionQuestionSchema>;

const questionResultCoreSchema = z.strictObject({
  questionId: questionIdSchema,
  answer: z.string(),
  status: questionAnswerStatusSchema,
  unknownRemainder: z.string(),
});

export const rawQuestionResultSchema = questionResultCoreSchema.extend({
  evidence: z.array(evidenceCitationSchema),
});
export type RawQuestionResult = z.infer<typeof rawQuestionResultSchema>;

export const questionResultSchema = questionResultCoreSchema.extend({
  questionText: z.string().min(1),
  evidence: z.array(evidenceReferenceSchema),
  hasInvalidCitations: z.boolean(),
});
export type QuestionResult = z.infer<typeof questionResultSchema>;

export const evidenceValidationReportSchema = z.strictObject({
  totalReferences: z.number().int().min(0),
  validReferences: z.number().int().min(0),
  invalidReferences: z.number().int().min(0),
  invalidReasons: z.array(z.string()),
});
export type EvidenceValidationReport = z.infer<typeof evidenceValidationReportSchema>;

export const assumptionSchema = z.strictObject({
  assumption: z.string().min(1),
  impact: z.string(),
});

export const decisionChangerSchema = z.strictObject({
  missingInformation: z.string().min(1),
  whyItCouldChangeDecision: z.string(),
  recommendedAction: z.string(),
  priority: priorityLevelSchema,
});
export type DecisionChanger = z.infer<typeof decisionChangerSchema>;

export const recommendedNextStepSchema = z.strictObject({
  action: z.string().min(1),
  reason: z.string(),
});

const extractionQualitySchema = z.strictObject({
  confidence: z.enum(["high", "medium", "low", "unreliable"]),
  characterCount: z.number().int().min(0),
  note: z.string().optional(),
  ocrConfidence: z.number().min(0).max(1).optional(),
});

const manifestDocumentSchema = z.strictObject({
  documentId: z.string().min(1),
  filename: z.string().min(1),
  kind: z.enum(["pdf", "docx", "txt"]),
  segmentCount: z.number().int().min(0),
  blankCount: z.number().int().min(0),
  failedCount: z.number().int().min(0),
  complete: z.boolean(),
  error: z.string().optional(),
});

const manifestUnitSchema = z.strictObject({
  documentId: z.string().min(1),
  filename: z.string().min(1),
  segmentId: z.string().min(1),
  location: segmentLocationSchema,
  locationLabel: z.string().min(1),
  extractionMethod: z.enum([
    "pdf-embedded-text",
    "pdf-ocr",
    "pdf-blank-page",
    "docx-paragraphs",
    "txt-paragraphs",
    "txt-lines",
  ]),
  quality: extractionQualitySchema,
  state: z.enum([
    "extracted",
    "blank",
    "extraction-failed",
    "ocr-failed",
    "pending-analysis",
    "analyzed",
    "analysis-failed",
  ]),
  chunkIds: z.array(z.string()),
  error: z.string().optional(),
});

export const coverageManifestSchema = z.strictObject({
  documents: z.array(manifestDocumentSchema),
  units: z.array(manifestUnitSchema),
  totalFiles: z.number().int().min(0),
  totalPages: z.number().int().min(0),
  totalSegments: z.number().int().min(0),
  chunkCount: z.number().int().min(0),
  processedChunkIds: z.array(z.string()),
  complete: z.boolean(),
  incompleteReason: z.string().optional(),
}) satisfies z.ZodType<CoverageManifest>;

export const chunkResponseSchema = z.strictObject({
  decisionValidation: decisionValidationSchema,
  claims: z.array(chunkClaimSchema),
});
export type ChunkResponse = z.infer<typeof chunkResponseSchema>;

export const aggregationResponseSchema = z.strictObject({
  decision: z.string().min(1),
  decisionValidation: decisionValidationSchema,
  decisionBrief: decisionBriefSchema,
  recommendationClaim: rawClaimSchema.refine((claim) => claim.kind === "recommendation", {
    message: "recommendationClaim.kind must be recommendation",
    path: ["kind"],
  }),
  conclusions: z.array(
    rawClaimSchema.refine((claim) => claim.kind === "conclusion", {
      message: "conclusions entries must have kind conclusion",
      path: ["kind"],
    })
  ),
  questionResults: z.array(rawQuestionResultSchema),
  executiveSummary: z.string().min(1),
  majorThemes: z.array(z.string().min(1)),
  assumptionsUsed: z.array(assumptionSchema),
  evidenceMissing: z.array(z.string().min(1)),
  decisionChangers: z.array(decisionChangerSchema),
  recommendedNextSteps: z.array(recommendedNextStepSchema),
});
export type AggregationResponse = z.infer<typeof aggregationResponseSchema>;

export const analysisResultSchema = z.strictObject({
  decision: z.string().min(1),
  decisionValidation: decisionValidationSchema,
  decisionBrief: decisionBriefSchema,
  researchReadiness: researchReadinessSchema,
  recommendationClaim: structuredClaimSchema,
  conclusions: z.array(structuredClaimSchema),
  factualFindings: z.array(structuredClaimSchema),
  risks: z.array(structuredClaimSchema),
  contradictions: z.array(structuredClaimSchema),
  alternatives: z.array(structuredClaimSchema),
  decisionQuestions: z.array(decisionQuestionSchema).min(1),
  questionResults: z.array(questionResultSchema),
  evidenceRegister: z.array(evidenceReferenceSchema),
  validationReport: evidenceValidationReportSchema,
  assumptionsUsed: z.array(assumptionSchema),
  evidenceMissing: z.array(z.string().min(1)),
  decisionChangers: z.array(decisionChangerSchema),
  recommendedNextSteps: z.array(recommendedNextStepSchema),
  majorThemes: z.array(z.string().min(1)),
  executiveSummary: z.string().min(1),
  coverage: coverageManifestSchema.optional(),
});
export type AnalysisResult = z.infer<typeof analysisResultSchema>;

export function formatSchemaIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 6)
    .map((issue) => `${issue.path.length > 0 ? issue.path.join(".") : "response"}: ${issue.message}`)
    .join("; ");
}

export type { DocumentKind, ExtractionConfidence, ExtractionMethod, SegmentState, UnitState };
