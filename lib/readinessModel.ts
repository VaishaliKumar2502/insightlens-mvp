import {
  CriterionCoverage,
  CriterionCoverageStatus,
  EvidenceReference,
  ReadinessBlocker,
  ReadinessState,
  ResearchReadiness,
  StructuredClaim,
  DecisionQuestion,
  QuestionResult,
} from "./analysisSchema";
import { CoverageManifest } from "./documentSegments";

const COVERAGE_FORMULA = "covered explicit criteria ÷ explicit criteria × 100";
const COVERED_RULE =
  "A criterion counts as covered only when its question result is answered, has at least one valid direct-support source passage, has no invalid citations, and is not contradicted by an unresolved material finding.";
const CALIBRATION_NOTE =
  "A statistically calibrated probability that the recommendation is correct is not available yet. Evidence-complete means the documented evidence passed completeness and citation checks for human review; it does not mean the recommended decision is objectively correct.";

function isUnresolvedMaterialContradiction(claim: StructuredClaim): boolean {
  const priority = claim.priority ?? claim.severity;
  if (priority === "Low") return false;
  return claim.evidence.some((item) => item.validation === "valid");
}

function uniqueEvidence(items: EvidenceReference[]): EvidenceReference[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${item.documentId}|${item.segmentId}|${item.relationship}|${item.quotation}|${item.validation}|${item.invalidReason ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function buildResearchReadiness(input: {
  manifest: CoverageManifest;
  decisionQuestions: DecisionQuestion[];
  questionResults: QuestionResult[];
  contradictions: StructuredClaim[];
  allClaims: StructuredClaim[];
}): ResearchReadiness {
  const { manifest, decisionQuestions, questionResults, contradictions, allClaims } = input;
  const blockers: ReadinessBlocker[] = [];
  const resultById = new Map(questionResults.map((result) => [result.questionId, result]));
  const expectedIds = new Set(decisionQuestions.map((question) => question.id));
  const seenIds = new Set<string>();

  for (const result of questionResults) {
    if (!expectedIds.has(result.questionId)) {
      blockers.push({
        id: `coverage-unexpected-${result.questionId}`,
        category: "coverage",
        message: `The response returned an unexpected question ID "${result.questionId}".`,
        resolution: "Re-run analysis so every result maps to an explicitly requested question.",
        evidence: result.evidence,
      });
      continue;
    }
    if (seenIds.has(result.questionId)) {
      blockers.push({
        id: `coverage-duplicate-${result.questionId}`,
        category: "coverage",
        message: `The response returned more than one result for ${result.questionId}.`,
        resolution: "Re-run analysis so each required question has exactly one result.",
        evidence: result.evidence,
      });
    }
    seenIds.add(result.questionId);
  }

  const failedUnits = manifest.units.filter(
    (unit) =>
      unit.state === "extraction-failed" ||
      unit.state === "ocr-failed" ||
      unit.state === "analysis-failed" ||
      unit.state === "pending-analysis"
  );
  for (const unit of failedUnits) {
    blockers.push({
      id: `coverage-unit-${unit.segmentId}`,
      category: "coverage",
      message: `${unit.filename} (${unit.locationLabel}) could not be processed reliably (${unit.state}).`,
      resolution: unit.error
        ? `Resolve the extraction issue: ${unit.error}`
        : "Re-upload a cleaner source or check the original document.",
      filename: unit.filename,
      locationLabel: unit.locationLabel,
      evidence: [],
    });
  }

  const incompleteChunks = manifest.chunkCount - manifest.processedChunkIds.length;
  if (incompleteChunks > 0) {
    blockers.push({
      id: "coverage-chunks",
      category: "coverage",
      message: `${incompleteChunks} required analysis chunk(s) did not finish processing.`,
      resolution: "Re-run analysis after the underlying API or quota issue is resolved.",
      evidence: [],
    });
  }

  for (const document of manifest.documents) {
    if (!document.complete) {
      blockers.push({
        id: `coverage-document-${document.documentId}`,
        category: "coverage",
        message: `${document.filename} has unprocessed units.`,
        resolution: document.error
          ? `Resolve the source problem: ${document.error}`
          : "Re-upload the document before relying on this analysis.",
        filename: document.filename,
        evidence: [],
      });
    }
  }

  if (!manifest.complete && blockers.every((blocker) => blocker.category !== "coverage")) {
    blockers.push({
      id: "coverage-manifest",
      category: "coverage",
      message: manifest.incompleteReason ?? "The source coverage manifest is incomplete.",
      resolution: "Re-run analysis so every accepted unit and analysis chunk completes.",
      evidence: [],
    });
  }

  const missingQuestions = decisionQuestions.filter((question) => !resultById.has(question.id));
  for (const question of missingQuestions) {
    blockers.push({
      id: `coverage-question-${question.id}`,
      category: "coverage",
      message: `The response did not answer ${question.id}: ${question.text}.`,
      resolution:
        "Re-run analysis or narrow the corpus so every explicitly requested question receives a result.",
      questionId: question.id,
      evidence: [],
    });
  }

  const unresolvedContradictions = contradictions.filter(isUnresolvedMaterialContradiction);
  const contradictionSegments = new Set(
    unresolvedContradictions.flatMap((claim) =>
      claim.evidence
        .filter((item) => item.validation === "valid")
        .map((item) => item.segmentId)
    )
  );

  const explicitCriteria = decisionQuestions.filter(
    (question) => question.sourceField === "criteria"
  );
  const suggestedCriteria =
    explicitCriteria.length === 0
      ? decisionQuestions.filter(
          (question) =>
            question.sourceField === "goal" || question.sourceField === "constraints"
        )
      : [];
  const criteriaToEvaluate = explicitCriteria.length > 0 ? explicitCriteria : suggestedCriteria;
  const criteria: CriterionCoverage[] = [];

  for (const question of criteriaToEvaluate) {
    const result = resultById.get(question.id);
    const supportingEvidence = (result?.evidence ?? []).filter(
      (item) =>
        item.validation === "valid" &&
        item.relationship !== "contradiction" &&
        item.relationship !== "context-only"
    );
    const invalidCitationCount = (result?.evidence ?? []).filter(
      (item) => item.validation === "invalid"
    ).length;
    const hasDirectSupport = supportingEvidence.some(
      (item) => item.relationship === "direct-support"
    );
    const hasPartialSupport = supportingEvidence.some(
      (item) => item.relationship === "partial-support"
    );
    const hasContradictingEvidence = (result?.evidence ?? []).some(
      (item) => item.validation === "valid" && item.relationship === "contradiction"
    );
    const overlapsUnresolvedContradiction = supportingEvidence.some((item) =>
      contradictionSegments.has(item.segmentId)
    );
    const isConflicting =
      result?.status === "conflicting evidence" ||
      hasContradictingEvidence ||
      overlapsUnresolvedContradiction;

    let status: CriterionCoverageStatus;
    if (explicitCriteria.length === 0) {
      status = "unconfirmed-suggestion";
    } else if (!result) {
      status = "unsupported";
    } else if (isConflicting) {
      status = "conflicting";
    } else if (result.status === "answered" && hasDirectSupport && invalidCitationCount === 0) {
      status = "covered";
    } else if (result.status === "partially answered" || hasPartialSupport) {
      status = "partially-supported";
    } else {
      status = "unsupported";
    }

    criteria.push({
      questionId: question.id,
      criterion: question.text,
      isSuggestion: explicitCriteria.length === 0,
      status,
      supportingEvidence,
      invalidCitationCount,
    });

    if (explicitCriteria.length === 0) continue;

    if (status === "unsupported") {
      blockers.push({
        id: `criterion-${question.id}`,
        category: "criterion",
        message: `The criterion "${question.text}" has no validated supporting passage in the supplied documents.`,
        resolution: "Upload a document covering this criterion or revise the criterion.",
        questionId: question.id,
        evidence: result?.evidence ?? [],
      });
    } else if (status === "partially-supported") {
      blockers.push({
        id: `criterion-${question.id}`,
        category: "criterion",
        message: `The criterion "${question.text}" is only partially supported by the supplied documents.`,
        resolution: "Provide the missing source passage or confirm the remaining gap.",
        questionId: question.id,
        evidence: result?.evidence ?? [],
      });
    } else if (status === "conflicting") {
      blockers.push({
        id: `criterion-${question.id}`,
        category: "criterion",
        message: `The criterion "${question.text}" is contradicted by an unresolved material finding.`,
        resolution: "Resolve the conflicting source passages before human review.",
        questionId: question.id,
        evidence: result?.evidence ?? [],
      });
    }
  }

  for (const claim of unresolvedContradictions) {
    blockers.push({
      id: `contradiction-${claim.claimId}`,
      category: "contradiction",
      message: `An unresolved material contradiction remains: ${claim.text}`,
      resolution:
        "Verify the conflicting source passages against the original documents and determine which applies.",
      evidence: claim.evidence,
    });
  }

  const invalidReferences = uniqueEvidence(
    [
      ...allClaims.flatMap((claim) => claim.evidence),
      ...questionResults.flatMap((result) => result.evidence),
    ].filter((item) => item.validation === "invalid")
  );
  for (const [index, reference] of invalidReferences.entries()) {
    blockers.push({
      id: `citation-${index}`,
      category: "citation",
      message: `A cited passage in "${reference.filename}" (${reference.locationLabel}) does not map to real extracted text: ${reference.invalidReason ?? "Invalid citation."}`,
      resolution:
        "Re-run analysis or inspect the extracted source text; do not rely on the flagged citation.",
      evidence: [reference],
    });
  }

  const ocrUnits = manifest.units.filter((unit) => unit.extractionMethod === "pdf-ocr");
  if (ocrUnits.length > 0) {
    blockers.push({
      id: "quality-ocr",
      category: "quality",
      message: `${ocrUnits.length} segment(s) used local OCR; reliability against the original document is uncertain.`,
      resolution: "Verify OCR-derived passages against the original document.",
      evidence: [],
    });
  }

  const lowQualityUnits = manifest.units.filter(
    (unit) =>
      unit.extractionMethod !== "pdf-ocr" &&
      (unit.quality.confidence === "low" || unit.quality.confidence === "unreliable")
  );
  if (lowQualityUnits.length > 0) {
    blockers.push({
      id: "quality-low-confidence",
      category: "quality",
      message: `${lowQualityUnits.length} extracted segment(s) have uncertain text quality.`,
      resolution: "Inspect those passages against the original source before relying on them.",
      evidence: [],
    });
  }

  if (explicitCriteria.length === 0) {
    blockers.push({
      id: "confirmation-suggested-criteria",
      category: "confirmation",
      message:
        "No explicit decision criteria were supplied. Criteria inferred from the decision context are suggestions and need confirmation.",
      resolution:
        "Enter explicit decision criteria in the decision form before declaring the evidence complete.",
      evidence: [],
    });
  }

  const criterionQuestionIds = new Set(criteriaToEvaluate.map((question) => question.id));
  const nonCriterionIssues = questionResults.filter(
    (result) =>
      expectedIds.has(result.questionId) &&
      !criterionQuestionIds.has(result.questionId) &&
      result.status !== "answered"
  );
  for (const result of nonCriterionIssues) {
    const question = decisionQuestions.find((item) => item.id === result.questionId);
    if (!question) continue;
    blockers.push({
      id: `coverage-noncriterion-${result.questionId}`,
      category: "coverage",
      message: `${result.questionId} ("${question.text}") is ${result.status}.`,
      resolution:
        "Provide evidence for this part of the decision context or narrow the question before human review.",
      questionId: result.questionId,
      evidence: result.evidence,
    });
  }

  const hasCoverageFailure = blockers.some(
    (blocker) =>
      blocker.category === "coverage" && !blocker.id.startsWith("coverage-noncriterion-")
  );
  const hasNotReadyIssue =
    criteria.some((item) => !item.isSuggestion && item.status !== "covered") ||
    unresolvedContradictions.length > 0 ||
    nonCriterionIssues.length > 0;
  const hasReviewIssue = blockers.some(
    (blocker) =>
      blocker.category === "citation" ||
      blocker.category === "quality" ||
      blocker.category === "confirmation"
  );

  let state: ReadinessState;
  if (hasCoverageFailure) state = "INCOMPLETE";
  else if (hasNotReadyIssue) state = "NOT_READY";
  else if (hasReviewIssue) state = "REVIEW_REQUIRED";
  else state = "EVIDENCE_COMPLETE_FOR_HUMAN_REVIEW";

  const coveredCriteriaCount = criteria.filter(
    (item) => !item.isSuggestion && item.status === "covered"
  ).length;
  const explicitCriteriaCount = explicitCriteria.length;
  const coveragePercent =
    explicitCriteriaCount === 0
      ? 0
      : Math.round((coveredCriteriaCount / explicitCriteriaCount) * 100);

  const summary =
    state === "INCOMPLETE"
      ? "Required processing or question coverage is incomplete; this result is not ready for human review."
      : state === "NOT_READY"
        ? `${coveredCriteriaCount} of ${explicitCriteriaCount} explicit criteria have validated source passages, and material evidence gaps or unresolved contradictions remain.`
        : state === "REVIEW_REQUIRED"
          ? explicitCriteriaCount === 0
            ? "No explicit decision criteria were supplied; suggested criteria require confirmation, and any citation or extraction-quality flags need human review."
            : `${coveredCriteriaCount} of ${explicitCriteriaCount} explicit criteria have validated source passages; citation validity, extraction quality, or criterion confirmation requires human review.`
          : `All ${explicitCriteriaCount} explicit criteria have validated source passages, all required processing and question results completed, and no blocking citation or contradiction issues remain. Ready for human review only.`;

  return {
    state,
    canProceedToHumanReview: state === "EVIDENCE_COMPLETE_FOR_HUMAN_REVIEW",
    evidenceCoverage: {
      explicitCriteriaCount,
      coveredCriteriaCount,
      coveragePercent,
      formula: COVERAGE_FORMULA,
      coveredRule: COVERED_RULE,
      criteria,
    },
    blockers,
    summary,
    calibration: {
      calibratedCorrectnessProbabilityAvailable: false,
      note: CALIBRATION_NOTE,
    },
  };
}
