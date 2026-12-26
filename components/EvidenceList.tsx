import { FileText } from "lucide-react";
import type { EvidenceReference } from "../lib/evidenceModel";

export function EvidenceList({
  references,
  onSelect,
  showQuotations = false,
}: {
  references: EvidenceReference[];
  onSelect: (reference: EvidenceReference) => void;
  showQuotations?: boolean;
}) {
  if (references.length === 0) {
    return (
      <p className="mt-3 text-sm text-slate-500">
        No exact source quotation was linked to this item.
      </p>
    );
  }

  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-2">
        {references.map((reference, index) => (
          <button
            key={`${reference.segmentId}-${index}`}
            type="button"
            onClick={() => onSelect(reference)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              reference.validation === "invalid"
                ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            {reference.filename} · {reference.locationLabel}
            {reference.validation === "invalid" ? " · Invalid" : ""}
          </button>
        ))}
      </div>
      {showQuotations && (
        <div className="mt-2 space-y-1.5">
          {references.map((reference, index) => (
            <p
              key={`${reference.segmentId}-quote-${index}`}
              className={`rounded-lg border px-2.5 py-1.5 text-xs leading-5 ${
                reference.validation === "invalid"
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-slate-200 bg-slate-50 text-slate-600"
              }`}
            >
              <span className="font-semibold text-slate-700">
                {reference.filename} · {reference.locationLabel}:
              </span>{" "}
              &quot;{reference.quotation}&quot;
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
