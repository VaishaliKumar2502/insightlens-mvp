export type DocumentKind = "pdf" | "docx" | "txt";

export type ExtractionMethod =
  | "pdf-embedded-text"
  | "pdf-ocr"
  | "pdf-blank-page"
  | "docx-paragraphs"
  | "txt-paragraphs"
  | "txt-lines";

export type ExtractionConfidence = "high" | "medium" | "low" | "unreliable";

export type SegmentLocation =
  | { kind: "pdf-page"; page: number; totalPages: number }
  | { kind: "docx-paragraph"; paragraphIndex: number; sectionIndex: number }
  | { kind: "txt-paragraph"; paragraphIndex: number; lineStart: number; lineEnd: number }
  | { kind: "txt-line"; lineNumber: number };

export interface ExtractionQuality {
  confidence: ExtractionConfidence;
  characterCount: number;
  note?: string;
  ocrConfidence?: number;
}

export type SegmentState =
  | "extracted"
  | "blank"
  | "extraction-failed"
  | "ocr-failed";

export type UnitState =
  | "extracted"
  | "blank"
  | "extraction-failed"
  | "ocr-failed"
  | "pending-analysis"
  | "analyzed"
  | "analysis-failed";

export interface DocumentSegment {
  documentId: string;
  filename: string;
  segmentId: string;
  text: string;
  location: SegmentLocation;
  extractionMethod: ExtractionMethod;
  quality: ExtractionQuality;
  state: SegmentState;
  error?: string;
}

export interface DocumentExtraction {
  documentId: string;
  filename: string;
  kind: DocumentKind;
  sizeBytes: number;
  pageCount?: number;
  segments: DocumentSegment[];
  notes: string[];
  completed: boolean;
  error?: string;
}

export interface ChunkItem {
  documentId: string;
  filename: string;
  segmentId: string;
  location: SegmentLocation;
  locationLabel: string;
  extractionMethod: ExtractionMethod;
  qualityNote?: string;
  text: string;
  partIndex: number;
  partCount: number;
  charStart: number;
  charEnd: number;
}

export interface AnalysisChunk {
  chunkId: string;
  items: ChunkItem[];
  characterCount: number;
}

export interface ManifestDocument {
  documentId: string;
  filename: string;
  kind: DocumentKind;
  segmentCount: number;
  blankCount: number;
  failedCount: number;
  complete: boolean;
  error?: string;
}

export interface ManifestUnit {
  documentId: string;
  filename: string;
  segmentId: string;
  location: SegmentLocation;
  locationLabel: string;
  extractionMethod: ExtractionMethod;
  quality: ExtractionQuality;
  state: UnitState;
  chunkIds: string[];
  error?: string;
}

export interface CoverageManifest {
  documents: ManifestDocument[];
  units: ManifestUnit[];
  totalFiles: number;
  totalPages: number;
  totalSegments: number;
  chunkCount: number;
  processedChunkIds: string[];
  complete: boolean;
  incompleteReason?: string;
}

export interface PipelineLimitInfo {
  maxFiles: number;
  maxFileBytes: number;
  maxTotalBytes: number;
  maxPdfPages: number;
  maxOcrPagesPerDocument: number;
  maxSegments: number;
  maxTotalCharacters: number;
  maxChunkCharacters: number;
  maxChunks: number;
}

export const PIPELINE_LIMITS: PipelineLimitInfo = {
  maxFiles: 20,
  maxFileBytes: 15 * 1024 * 1024,
  maxTotalBytes: 40 * 1024 * 1024,
  maxPdfPages: 300,
  maxOcrPagesPerDocument: 40,
  maxSegments: 2000,
  maxTotalCharacters: 400000,
  maxChunkCharacters: 9000,
  maxChunks: 60,
};

const CHUNK_ITEM_OVERHEAD = 160;

export class PipelineLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PipelineLimitError";
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatLocation(location: SegmentLocation): string {
  switch (location.kind) {
    case "pdf-page":
      return `page ${location.page} of ${location.totalPages}`;
    case "docx-paragraph":
      return `paragraph ${location.paragraphIndex + 1}, section ${location.sectionIndex + 1}`;
    case "txt-paragraph":
      return `paragraph ${location.paragraphIndex + 1}, lines ${location.lineStart}-${location.lineEnd}`;
    case "txt-line":
      return `line ${location.lineNumber}`;
  }
}

export function createSegmentId(documentId: string, index: number): string {
  return `${documentId}:seg-${index + 1}`;
}

export function getExtractionFailureReason(extraction: DocumentExtraction): string | undefined {
  if (extraction.error) return extraction.error;
  const failed = extraction.segments.filter(
    (segment) => segment.state === "extraction-failed" || segment.state === "ocr-failed"
  );
  if (failed.length === 0) return undefined;
  const labels = failed.map((segment) => formatLocation(segment.location)).join(", ");
  return `${extraction.filename}: ${failed.length} unit(s) could not be processed (${labels}).`;
}

function splitTextExhaustively(text: string, maxChars: number): { start: number; end: number }[] {
  const ranges: { start: number; end: number }[] = [];
  let start = 0;

  while (start < text.length) {
    let end = Math.min(start + maxChars, text.length);
    if (end < text.length) {
      const searchFrom = Math.max(start + Math.floor(maxChars * 0.7), start + 1);
      const window = text.slice(searchFrom, end);
      const lastBreak = Math.max(window.lastIndexOf("\n"), window.lastIndexOf(" "));
      if (lastBreak >= 0) {
        const candidate = searchFrom + lastBreak + 1;
        if (candidate > start) end = candidate;
      }
    }
    ranges.push({ start, end });
    start = end;
  }

  return ranges;
}

export function buildAnalysisChunks(extractions: DocumentExtraction[]): AnalysisChunk[] {
  const chunks: AnalysisChunk[] = [];
  const maxPartChars = PIPELINE_LIMITS.maxChunkCharacters - CHUNK_ITEM_OVERHEAD;
  let currentItems: ChunkItem[] = [];
  let currentChars = 0;

  const flush = () => {
    if (currentItems.length === 0) return;
    chunks.push({
      chunkId: `chunk-${chunks.length + 1}`,
      items: currentItems,
      characterCount: currentChars,
    });
    currentItems = [];
    currentChars = 0;
  };

  for (const extraction of extractions) {
    for (const segment of extraction.segments) {
      if (segment.state !== "extracted" || !segment.text.length) continue;

      const ranges = splitTextExhaustively(segment.text, maxPartChars);
      const partCount = ranges.length;
      const locationLabel = formatLocation(segment.location);

      ranges.forEach((range, index) => {
        const itemText = segment.text.slice(range.start, range.end);
        const itemChars = itemText.length + CHUNK_ITEM_OVERHEAD;
        const item: ChunkItem = {
          documentId: segment.documentId,
          filename: segment.filename,
          segmentId: segment.segmentId,
          location: segment.location,
          locationLabel,
          extractionMethod: segment.extractionMethod,
          qualityNote: segment.quality.note,
          text: itemText,
          partIndex: index + 1,
          partCount,
          charStart: range.start,
          charEnd: range.end,
        };

        if (currentItems.length > 0 && currentChars + itemChars > PIPELINE_LIMITS.maxChunkCharacters) {
          flush();
        }

        currentItems.push(item);
        currentChars += itemChars;
      });
    }
  }

  flush();

  if (chunks.length > PIPELINE_LIMITS.maxChunks) {
    throw new PipelineLimitError(
      `This corpus needs ${chunks.length} analysis chunks, exceeding the supported limit of ${PIPELINE_LIMITS.maxChunks}. Upload fewer or shorter documents so the entire corpus can be analysed without omissions.`
    );
  }

  return chunks;
}

export function validateCorpusLimits(
  extractions: DocumentExtraction[],
  chunks: AnalysisChunk[]
): void {
  const totalBytes = extractions.reduce((sum, item) => sum + item.sizeBytes, 0);
  const totalPages = extractions.reduce((sum, item) => sum + (item.pageCount ?? 0), 0);
  const totalSegments = extractions.reduce((sum, item) => sum + item.segments.length, 0);
  const totalCharacters = extractions.reduce(
    (sum, item) =>
      sum + item.segments.reduce((segmentSum, segment) => segmentSum + segment.text.length, 0),
    0
  );

  const checks: { actual: number; limit: number; label: string }[] = [
    { actual: extractions.length, limit: PIPELINE_LIMITS.maxFiles, label: "files" },
    { actual: totalBytes, limit: PIPELINE_LIMITS.maxTotalBytes, label: "total upload size" },
    { actual: totalPages, limit: PIPELINE_LIMITS.maxPdfPages, label: "PDF pages" },
    { actual: totalSegments, limit: PIPELINE_LIMITS.maxSegments, label: "source segments" },
    { actual: totalCharacters, limit: PIPELINE_LIMITS.maxTotalCharacters, label: "extracted characters" },
    { actual: chunks.length, limit: PIPELINE_LIMITS.maxChunks, label: "analysis chunks" },
  ];

  for (const check of checks) {
    if (check.actual > check.limit) {
      const actualDisplay = check.label === "total upload size" ? formatBytes(check.actual) : String(check.actual);
      const limitDisplay = check.label === "total upload size" ? formatBytes(check.limit) : String(check.limit);
      throw new PipelineLimitError(
        `This corpus exceeds the supported ${check.label} limit (${actualDisplay} vs ${limitDisplay}). ` +
          `Supported limits: ${PIPELINE_LIMITS.maxFiles} files, ${formatBytes(PIPELINE_LIMITS.maxFileBytes)} per file, ` +
          `${formatBytes(PIPELINE_LIMITS.maxTotalBytes)} total, ${PIPELINE_LIMITS.maxPdfPages} PDF pages, ` +
          `${PIPELINE_LIMITS.maxSegments} segments, ${PIPELINE_LIMITS.maxTotalCharacters} extracted characters, ` +
          `${PIPELINE_LIMITS.maxChunks} analysis chunks. No content was truncated.`
      );
    }
  }
}

export function createCoverageManifest(
  extractions: DocumentExtraction[],
  chunks: AnalysisChunk[]
): CoverageManifest {
  const units: ManifestUnit[] = [];
  const documents: ManifestDocument[] = [];

  for (const extraction of extractions) {
    let blankCount = 0;
    let failedCount = 0;

    for (const segment of extraction.segments) {
      if (segment.state === "blank") blankCount += 1;
      if (segment.state === "extraction-failed" || segment.state === "ocr-failed") failedCount += 1;

      units.push({
        documentId: segment.documentId,
        filename: segment.filename,
        segmentId: segment.segmentId,
        location: segment.location,
        locationLabel: formatLocation(segment.location),
        extractionMethod: segment.extractionMethod,
        quality: segment.quality,
        state: segment.state,
        chunkIds: [],
        error: segment.error,
      });
    }

    documents.push({
      documentId: extraction.documentId,
      filename: extraction.filename,
      kind: extraction.kind,
      segmentCount: extraction.segments.length,
      blankCount,
      failedCount,
      complete: extraction.completed,
      error: extraction.error,
    });
  }

  for (const chunk of chunks) {
    for (const item of chunk.items) {
      const unit = units.find((entry) => entry.segmentId === item.segmentId);
      if (unit && !unit.chunkIds.includes(chunk.chunkId)) {
        unit.chunkIds.push(chunk.chunkId);
        if (unit.state === "extracted") unit.state = "pending-analysis";
      }
    }
  }

  return {
    documents,
    units,
    totalFiles: extractions.length,
    totalPages: extractions.reduce((sum, item) => sum + (item.pageCount ?? 0), 0),
    totalSegments: units.length,
    chunkCount: chunks.length,
    processedChunkIds: [],
    complete: false,
  };
}

export function markChunkProcessed(
  manifest: CoverageManifest,
  chunkId: string,
  state: "analyzed" | "analysis-failed",
  reason?: string
): CoverageManifest {
  const units = manifest.units.map((unit) => {
    if (!unit.chunkIds.includes(chunkId)) return unit;
    if (unit.state === "blank" || unit.state === "extraction-failed" || unit.state === "ocr-failed") {
      return unit;
    }
    return {
      ...unit,
      state,
      error: state === "analysis-failed" ? reason : undefined,
    };
  });

  const processedChunkIds = manifest.processedChunkIds.includes(chunkId)
    ? manifest.processedChunkIds
    : [...manifest.processedChunkIds, chunkId];

  const complete =
    processedChunkIds.length === manifest.chunkCount &&
    units.every(
      (unit) =>
        unit.state === "blank" ||
        unit.state === "analyzed"
    ) &&
    manifest.documents.every((document) => document.complete);

  return {
    ...manifest,
    units,
    processedChunkIds,
    complete,
    incompleteReason: state === "analysis-failed" ? reason : manifest.incompleteReason,
  };
}

export function formatManifestSummary(manifest: CoverageManifest): string {
  return `${manifest.totalFiles} file(s), ${manifest.totalSegments} source segment(s), ${manifest.chunkCount} chunk(s)`;
}
