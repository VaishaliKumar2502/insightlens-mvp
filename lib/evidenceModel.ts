import {
  DocumentExtraction,
  DocumentSegment,
  formatLocation,
  SegmentLocation,
} from "./documentSegments";
import {
  AnalysisResult,
  ClaimKind,
  ClaimStatus,
  DecisionQuestion,
  EVIDENCE_RELATIONSHIPS,
  EvidenceReference,
  EvidenceRelationship,
  EvidenceValidationReport,
  PriorityLevel,
  QuestionAnswerStatus,
  QUESTION_STATUSES,
  QuestionResult,
  priorityLevelSchema,
  segmentLocationSchema,
  StructuredClaim,
} from "./analysisSchema";

export type {
  AnalysisResult,
  ClaimKind,
  ClaimStatus,
  DecisionQuestion,
  EvidenceReference,
  EvidenceRelationship,
  EvidenceValidationReport,
  PriorityLevel,
  QuestionAnswerStatus,
  QuestionResult,
  StructuredClaim,
};
export { EVIDENCE_RELATIONSHIPS, QUESTION_STATUSES };

export interface SourceLookup {
  documentsById: Map<string, DocumentExtraction>;
  segmentsById: Map<string, DocumentSegment>;
}

export function buildSourceLookup(extractions: DocumentExtraction[]): SourceLookup {
  const documentsById = new Map<string, DocumentExtraction>();
  const segmentsById = new Map<string, DocumentSegment>();

  for (const extraction of extractions) {
    documentsById.set(extraction.documentId, extraction);
    for (const segment of extraction.segments) {
      segmentsById.set(segment.segmentId, segment);
    }
  }

  return { documentsById, segmentsById };
}

export function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function findExactQuotation(segmentText: string, candidate: string): string | null {
  const needle = normalizeWhitespace(candidate);
  if (needle.length < 3) return null;

  const wordRegex = /\S+/g;
  let normalized = "";
  const starts: number[] = [];
  let match: RegExpExecArray | null;

  while ((match = wordRegex.exec(segmentText)) !== null) {
    if (starts.length > 0) {
      normalized += " ";
      starts.push(match.index);
    }
    normalized += match[0];
    for (let i = 0; i < match[0].length; i += 1) {
      starts.push(match.index + i);
    }
  }

  const position = normalized.indexOf(needle);
  if (position < 0) return null;

  const lastIndex = position + needle.length - 1;
  const start = starts[position];
  const end = starts[lastIndex] + 1;
  return segmentText.slice(start, end);
}

export function toRelationship(value: unknown): EvidenceRelationship | null {
  const normalized = asString(value).trim().toLowerCase().replace(/[\s_]+/g, "-");
  return EVIDENCE_RELATIONSHIPS.find((item) => item === normalized) ?? null;
}

export function toPriority(value: unknown): PriorityLevel | null {
  const result = priorityLevelSchema.safeParse(value);
  return result.success ? result.data : null;
}

export function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function locationMatches(raw: unknown, rawLabel: unknown, expected: SegmentLocation): boolean {
  const expectedLabel = normalizeWhitespace(formatLocation(expected));
  const label = normalizeWhitespace(asString(rawLabel));
  if (label && label === expectedLabel) return true;

  const location = asObject(raw);
  if (Object.keys(location).length === 0) return false;
  if (location.kind !== expected.kind) return false;

  switch (expected.kind) {
    case "pdf-page":
      return location.page === expected.page && location.totalPages === expected.totalPages;
    case "docx-paragraph":
      return (
        location.paragraphIndex === expected.paragraphIndex &&
        location.sectionIndex === expected.sectionIndex
      );
    case "txt-paragraph":
      return (
        location.paragraphIndex === expected.paragraphIndex &&
        location.lineStart === expected.lineStart &&
        location.lineEnd === expected.lineEnd
      );
    case "txt-line":
      return location.lineNumber === expected.lineNumber;
  }
}

export function validateEvidenceReference(
  raw: unknown,
  lookup: SourceLookup
): EvidenceReference {
  const record = asObject(raw);
  const documentId = asString(record.documentId).trim();
  const filename = asString(record.filename).trim();
  const segmentId = asString(record.segmentId).trim();
  const quotationCandidate = asString(record.quotation);
  const relationship = toRelationship(record.relationship);

  const parsedLocation = segmentLocationSchema.safeParse(record.location);
  const invalid = (reason: string): EvidenceReference => ({
    documentId,
    filename,
    segmentId,
    location: parsedLocation.success ? parsedLocation.data : null,
    locationLabel:
      asString(record.locationLabel) ||
      (parsedLocation.success ? formatLocation(parsedLocation.data) : "(invalid location)"),
    quotation: quotationCandidate,
    relationship: relationship ?? "context-only",
    validation: "invalid",
    invalidReason: reason,
  });

  if (!documentId) return invalid("Missing document ID.");
  if (!filename) return invalid("Missing filename.");
  if (!segmentId) return invalid("Missing segment ID.");
  if (!relationship) return invalid("Missing or unknown relationship type.");

  const document = lookup.documentsById.get(documentId);
  if (!document) return invalid(`Unknown document ID "${documentId}".`);
  if (document.filename !== filename) {
    return invalid(`Filename "${filename}" does not match document ID "${documentId}".`);
  }

  const segment = lookup.segmentsById.get(segmentId);
  if (!segment) return invalid(`Unknown segment ID "${segmentId}".`);
  if (segment.documentId !== documentId || segment.filename !== filename) {
    return invalid(`Segment "${segmentId}" does not belong to "${filename}".`);
  }

  const locationLabel = formatLocation(segment.location);
  if (!locationMatches(record.location, record.locationLabel, segment.location)) {
    return invalid(`Location does not match segment "${segmentId}" (expected ${locationLabel}).`);
  }

  const exactQuotation = findExactQuotation(segment.text, quotationCandidate);
  if (!exactQuotation) {
    return invalid(`Quotation was not found in segment "${segmentId}" of "${filename}".`);
  }

  return {
    documentId,
    filename,
    segmentId,
    location: segment.location,
    locationLabel,
    quotation: exactQuotation,
    relationship,
    validation: "valid",
  };
}

export function validateEvidenceList(raw: unknown, lookup: SourceLookup): EvidenceReference[] {
  return asArray(raw).map((entry) => validateEvidenceReference(entry, lookup));
}

export function validateClaim(
  raw: unknown,
  lookup: SourceLookup,
  claimId: string,
  kind: ClaimKind
): StructuredClaim {
  const record = asObject(raw);
  const evidence = validateEvidenceList(record.evidence, lookup);
  const hasInvalidCitations = evidence.some((item) => item.validation === "invalid");
  const valid = evidence.filter((item) => item.validation === "valid");
  const direct = valid.some((item) => item.relationship === "direct-support");
  const partial = valid.some(
    (item) => item.relationship === "partial-support" || item.relationship === "contradiction"
  );
  const inference = valid.some((item) => item.relationship === "inference");

  let status: ClaimStatus;
  if (direct) status = "source-linked";
  else if (partial) status = "partially-linked";
  else if (inference) status = "inference";
  else if (record.status === "evidence-missing" && evidence.length === 0) status = "evidence-missing";
  else status = "unsupported";

  return {
    claimId: asString(record.claimId) || claimId,
    kind,
    text: asString(record.text),
    detail: asString(record.detail),
    status,
    evidence,
    hasInvalidCitations,
    severity: kind === "risk" ? toPriority(record.severity) ?? undefined : undefined,
    priority:
      kind === "alternative" || kind === "conclusion" ? toPriority(record.priority) ?? undefined : undefined,
  };
}

export function isValidSourceLink(reference: EvidenceReference): boolean {
  return reference.validation === "valid" && reference.relationship !== "context-only";
}

export function buildEvidenceRegister(
  claims: StructuredClaim[],
  questionResults: QuestionResult[]
): EvidenceReference[] {
  const all = [
    ...claims.flatMap((claim) => claim.evidence),
    ...questionResults.flatMap((result) => result.evidence),
  ];

  const seen = new Set<string>();
  return all.filter((reference) => {
    if (reference.validation !== "valid") return false;
    const key = `${reference.documentId}|${reference.segmentId}|${reference.locationLabel}|${reference.relationship}|${normalizeWhitespace(reference.quotation)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function buildValidationReport(
  claims: StructuredClaim[],
  questionResults: QuestionResult[]
): EvidenceValidationReport {
  const all = [
    ...claims.flatMap((claim) => claim.evidence),
    ...questionResults.flatMap((result) => result.evidence),
  ];
  const invalidReasons = all
    .filter((item) => item.validation === "invalid")
    .map((item) => `${item.filename || item.documentId || "Unknown source"} (${item.segmentId}): ${item.invalidReason}`);

  return {
    totalReferences: all.length,
    validReferences: all.length - invalidReasons.length,
    invalidReferences: invalidReasons.length,
    invalidReasons: [...new Set(invalidReasons)],
  };
}

export interface DecisionQuestionInput {
  description: string;
  goal: string;
  constraints: string;
  preferences: string;
  criteria: string;
}

export const MAX_DECISION_QUESTIONS = 25;

function splitExplicitItems(text: string, splitOnCommas: boolean): string[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const parts = normalized
    .split(splitOnCommas ? /[\n;]+|,/ : /[\n;]+/)
    .map((part) => part.replace(/\s+/g, " ").replace(/^[-•*\d.)]+\s*/, "").trim())
    .map((part) => part.replace(/\s+and$/i, "").trim())
    .filter((part) => part.length >= 3);

  return parts.length > 0 ? parts : [normalized];
}

export function buildDecisionQuestions(decision: DecisionQuestionInput): DecisionQuestion[] {
  const fields: {
    field: DecisionQuestion["sourceField"];
    text: string;
    splitOnCommas: boolean;
  }[] = [
    { field: "description", text: decision.description, splitOnCommas: false },
    { field: "goal", text: decision.goal, splitOnCommas: false },
    { field: "constraints", text: decision.constraints, splitOnCommas: false },
    { field: "preferences", text: decision.preferences, splitOnCommas: false },
    { field: "criteria", text: decision.criteria, splitOnCommas: true },
  ];

  const questions: DecisionQuestion[] = [];
  for (const entry of fields) {
    for (const text of splitExplicitItems(entry.text, entry.splitOnCommas)) {
      questions.push({
        id: `Q-${questions.length + 1}`,
        sourceField: entry.field,
        text,
      });
    }
  }

  return questions;
}

export interface QuestionCoverageValidation {
  missingIds: string[];
  duplicateIds: string[];
  unexpectedIds: string[];
  complete: boolean;
}

export function validateQuestionCoverage(
  expected: DecisionQuestion[],
  results: { questionId: string }[]
): QuestionCoverageValidation {
  const expectedIds = expected.map((question) => question.id);
  const expectedSet = new Set(expectedIds);
  const seen = new Set<string>();
  const duplicateIds: string[] = [];
  const unexpectedIds: string[] = [];

  for (const result of results) {
    const id = asString(result.questionId).trim();
    if (!expectedSet.has(id)) {
      unexpectedIds.push(id || "(empty)");
      continue;
    }
    if (seen.has(id)) duplicateIds.push(id);
    seen.add(id);
  }

  const missingIds = expectedIds.filter((id) => !seen.has(id));
  return {
    missingIds,
    duplicateIds,
    unexpectedIds,
    complete: missingIds.length === 0 && duplicateIds.length === 0 && unexpectedIds.length === 0,
  };
}
