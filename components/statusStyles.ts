import type { QuestionAnswerStatus } from "../lib/analysisSchema";

export const QUESTION_STATUS_STYLES: Record<QuestionAnswerStatus, string> = {
  answered: "border-green-200 bg-green-50 text-green-700",
  "partially answered": "border-amber-200 bg-amber-50 text-amber-700",
  "insufficient evidence": "border-red-200 bg-red-50 text-red-700",
  "conflicting evidence": "border-orange-200 bg-orange-50 text-orange-700",
};
