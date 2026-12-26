import jsPDF from "jspdf";
import type { CoverageManifest } from "./documentSegments";
import type { AnalysisResult, EvidenceReference, StructuredClaim } from "./evidenceModel";
import {
  BLOCKER_CATEGORY_LABELS,
  CLAIM_KIND_LABELS,
  READINESS_LABELS,
  RELATIONSHIP_LABELS,
} from "./displayLabels";

function formatCitation(reference: EvidenceReference): string {
  const marker = reference.validation === "invalid" ? " [INVALID CITATION]" : "";
  return `${reference.filename} (${reference.locationLabel}) | ${RELATIONSHIP_LABELS[reference.relationship]} | "${reference.quotation}"${marker}`;
}

export function exportDecisionBriefPdf(options: {
  result: AnalysisResult;
  coverageManifest?: CoverageManifest | null;
}): void {
  const { result, coverageManifest } = options;
  const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 48;
  const contentWidth = pageWidth - margin * 2;
  let y = 54;

  const addPageIfNeeded = (neededHeight = 80) => {
    if (y + neededHeight > pageHeight - margin) {
      pdf.addPage();
      y = margin;
    }
  };

  const addText = (
    text: string,
    options: {
      size?: number;
      style?: "normal" | "bold";
      color?: [number, number, number];
      gapAfter?: number;
      lineHeight?: number;
    } = {}
  ) => {
    const {
      size = 10,
      style = "normal",
      color = [51, 65, 85],
      gapAfter = 10,
      lineHeight = size + 5,
    } = options;
    if (!text) return;
    pdf.setFont("helvetica", style);
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
    const lines = pdf.splitTextToSize(text, contentWidth) as string[];
    addPageIfNeeded(lines.length * lineHeight + gapAfter);
    pdf.text(lines, margin, y);
    y += lines.length * lineHeight + gapAfter;
  };

  const addSectionTitle = (title: string) => {
    addPageIfNeeded(60);
    y += 8;
    pdf.setDrawColor(226, 232, 240);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 24;
    addText(title, {
      size: 15,
      style: "bold",
      color: [15, 23, 42],
      gapAfter: 14,
    });
  };

  const addLabelValue = (label: string, value: string) => {
    if (!value) return;
    addText(label, { size: 9, style: "bold", color: [71, 85, 105], gapAfter: 4 });
    addText(value, { size: 10.5, color: [30, 41, 59], gapAfter: 12 });
  };

  const addClaim = (claim: StructuredClaim) => {
    addText(`${CLAIM_KIND_LABELS[claim.kind]} (${claim.claimId}) [${claim.status}]`, {
      size: 10,
      style: "bold",
      color: [30, 64, 175],
      gapAfter: 4,
    });
    addText(claim.text, { size: 10.5, color: [15, 23, 42], gapAfter: 6 });
    if (claim.detail) addText(claim.detail, { size: 9.5, gapAfter: 6 });
    for (const reference of claim.evidence) {
      addText(`  Citation: ${formatCitation(reference)}`, {
        size: 8.5,
        color: reference.validation === "invalid" ? [185, 28, 28] : [71, 85, 105],
        gapAfter: 5,
      });
    }
    y += 6;
  };

  const readiness = result.researchReadiness;
  const questionResultById = new Map(result.questionResults.map((item) => [item.questionId, item]));

  pdf.setFillColor(37, 99, 235);
  pdf.rect(0, 0, pageWidth, 92, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(22);
  pdf.text("InsightLens Decision Brief", margin, 42);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text(`Generated ${new Date().toLocaleString()}`, margin, 64);
  y = 126;

  addSectionTitle("Decision Brief");
  addLabelValue("Final Decision", result.decisionBrief.finalDecision);
  addLabelValue("Rationale", result.decisionBrief.rationale);
  addLabelValue("Evidence Summary", result.decisionBrief.evidenceSummary);
  addLabelValue("Remaining Risk", result.decisionBrief.riskSummary);
  addLabelValue("Next Best Action", result.decisionBrief.nextBestAction);

  addSectionTitle("Human Review Notice");
  addText(
    "This analysis is AI-generated decision support. Verify important claims against the original source passages before acting on them. Evidence coverage is not a probability that the recommendation is correct. InsightLens does not replace qualified professional advice for consequential legal, medical, financial, or other regulated decisions.",
    { size: 10, color: [71, 85, 105], lineHeight: 15 }
  );

  addSectionTitle("Recommendation Claim");
  addClaim(result.recommendationClaim);

  addSectionTitle("Decision Questions and Coverage");
  for (const question of result.decisionQuestions) {
    const entry = questionResultById.get(question.id);
    addText(`${question.id} [${entry?.status ?? "missing result"}]: ${question.text}`, {
      size: 10,
      style: "bold",
      color: [15, 23, 42],
      gapAfter: 4,
    });
    addText(entry?.answer || "No answer was returned.", { size: 10, gapAfter: 5 });
    if (entry?.unknownRemainder) {
      addText(`Remaining unknown: ${entry.unknownRemainder}`, {
        size: 9,
        color: [146, 64, 14],
        gapAfter: 5,
      });
    }
    for (const reference of entry?.evidence ?? []) {
      addText(`  Citation: ${formatCitation(reference)}`, {
        size: 8.5,
        color: reference.validation === "invalid" ? [185, 28, 28] : [71, 85, 105],
        gapAfter: 5,
      });
    }
    y += 6;
  }

  addSectionTitle("Research Readiness and Citation Validation");
  addLabelValue("Readiness State", READINESS_LABELS[readiness.state]);
  addLabelValue("Summary", readiness.summary);
  addLabelValue(
    "Evidence Coverage",
    `${readiness.evidenceCoverage.coveredCriteriaCount} of ${readiness.evidenceCoverage.explicitCriteriaCount} explicit criteria (${readiness.evidenceCoverage.coveragePercent}%). Formula: ${readiness.evidenceCoverage.formula}`
  );
  addLabelValue("Covered Rule", readiness.evidenceCoverage.coveredRule);
  if (readiness.evidenceCoverage.criteria.length > 0) {
    addLabelValue(
      "Criterion Coverage",
      readiness.evidenceCoverage.criteria
        .map(
          (item) =>
            `${item.questionId} [${item.status}${item.isSuggestion ? " · suggestion" : ""}]: ${item.criterion}`
        )
        .join("\n")
    );
  }
  addLabelValue(
    "Readiness Blockers",
    readiness.blockers.length > 0
      ? readiness.blockers
          .map(
            (blocker) =>
              `${BLOCKER_CATEGORY_LABELS[blocker.category]}${blocker.questionId ? ` (${blocker.questionId})` : ""}: ${blocker.message} Resolve: ${blocker.resolution}`
          )
          .join("\n")
      : "None."
  );
  addLabelValue("Calibration", readiness.calibration.note);
  addLabelValue(
    "Citations",
    `${result.validationReport.validReferences} valid, ${result.validationReport.invalidReferences} invalid out of ${result.validationReport.totalReferences}`
  );
  for (const invalidReason of result.validationReport.invalidReasons) {
    addText(`Rejected: ${invalidReason}`, { size: 9, color: [185, 28, 28], gapAfter: 5 });
  }
  if (coverageManifest) {
    addLabelValue(
      "Source Coverage",
      `${coverageManifest.totalFiles} file(s), ${coverageManifest.totalSegments} source segment(s), ${coverageManifest.chunkCount} chunk(s)`
    );
    addLabelValue(
      "Coverage Complete",
      coverageManifest.complete ? "Yes" : `No: ${coverageManifest.incompleteReason ?? "unknown reason"}`
    );
  }

  if (result.executiveSummary) {
    addSectionTitle("Analysis Summary");
    addText(result.executiveSummary, { size: 10.5, lineHeight: 16 });
  }

  const claimSections: { title: string; claims: StructuredClaim[] }[] = [
    { title: "Conclusions", claims: result.conclusions },
    { title: "Key Findings", claims: result.factualFindings },
    { title: "Risks", claims: result.risks },
    { title: "Contradictions", claims: result.contradictions },
    { title: "Alternatives", claims: result.alternatives },
  ];
  for (const section of claimSections) {
    addSectionTitle(section.title);
    if (section.claims.length > 0) {
      section.claims.forEach(addClaim);
    } else {
      addText(`No ${section.title.toLowerCase()} were identified from the uploaded research.`);
    }
  }

  addSectionTitle("What Could Change This Decision?");
  if (result.decisionChangers.length > 0) {
    result.decisionChangers.forEach((item) => {
      addText(`${item.priority} impact - ${item.missingInformation}`, {
        size: 10,
        style: "bold",
        color: [15, 23, 42],
        gapAfter: 4,
      });
      addText(item.whyItCouldChangeDecision, { size: 9.5, gapAfter: 4 });
      if (item.recommendedAction) {
        addText(`Recommended action: ${item.recommendedAction}`, {
          size: 9.5,
          color: [30, 64, 175],
          gapAfter: 8,
        });
      }
    });
  } else {
    addText("No decision-changing gaps were detected from the uploaded research.");
  }

  addSectionTitle("Recommended Next Steps");
  if (result.recommendedNextSteps.length > 0) {
    result.recommendedNextSteps.forEach((step) => {
      addText(step.action, { size: 10, style: "bold", color: [15, 23, 42], gapAfter: 3 });
      addText(step.reason, { size: 9.5, gapAfter: 8 });
    });
  } else {
    addText("No urgent follow-up action was identified from the uploaded research.");
  }

  addSectionTitle("Evidence Register");
  if (result.evidenceRegister.length > 0) {
    result.evidenceRegister.forEach((reference) => {
      addText(formatCitation(reference), { size: 8.5, gapAfter: 6 });
    });
  } else {
    addText("No validated exact source quotations were retained.");
  }

  addSectionTitle("Assumptions, Missing Evidence and Major Themes");
  addLabelValue(
    "Assumptions Used",
    result.assumptionsUsed
      .map((item) => `${item.assumption}${item.impact ? ` — ${item.impact}` : ""}`)
      .join("\n")
  );
  addLabelValue("Missing Evidence", result.evidenceMissing.join("\n"));
  addLabelValue("Major Themes", result.majorThemes.join(", "));

  const pageCount = pdf.getNumberOfPages();
  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    pdf.setPage(pageNumber);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text(
      `InsightLens Decision Brief • Page ${pageNumber} of ${pageCount}`,
      margin,
      pageHeight - 24
    );
  }

  const filenameDate = new Date().toISOString().slice(0, 10);
  const decisionSlug = result.decision
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 48);
  pdf.save(`insightlens-decision-brief-${decisionSlug || "analysis"}-${filenameDate}.pdf`);
}
