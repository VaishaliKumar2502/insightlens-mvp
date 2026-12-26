import type { PDFPageProxy } from "pdfjs-dist";
import {
  createSegmentId,
  DocumentExtraction,
  DocumentKind,
  DocumentSegment,
  formatBytes,
  getExtractionFailureReason,
  PipelineLimitError,
  PIPELINE_LIMITS,
  SegmentLocation,
} from "./documentSegments";

export type ExtractionStageCallback = (stage: string) => void;

interface OcrWorkerLike {
  recognize(image: HTMLCanvasElement): Promise<{ data: { text: string; confidence: number } }>;
  terminate(): Promise<unknown>;
}

const MIN_EMBEDDED_TEXT_CHARS = 20;
const MIN_OCR_TEXT_CHARS = 5;
const MEDIUM_OCR_CONFIDENCE = 70;
const BLANK_INK_RATIO = 0.0005;

export async function extractDocumentSegments(
  file: File,
  documentId: string,
  onStage?: ExtractionStageCallback
): Promise<DocumentExtraction> {
  const extension = file.name.split(".").pop()?.toLowerCase();
  const kind: DocumentKind | undefined =
    extension === "pdf" ? "pdf" : extension === "docx" ? "docx" : extension === "txt" ? "txt" : undefined;

  if (!kind) {
    throw new Error(`Unsupported file type "${extension ?? "unknown"}". Supported formats: PDF, DOCX, TXT.`);
  }

  if (file.size > PIPELINE_LIMITS.maxFileBytes) {
    throw new PipelineLimitError(
      `"${file.name}" is ${formatBytes(file.size)}, exceeding the ${formatBytes(PIPELINE_LIMITS.maxFileBytes)} per-file limit. ` +
        "The file was rejected before extraction and no content was truncated."
    );
  }

  const notes: string[] = [];
  let segments: DocumentSegment[];
  let pageCount: number | undefined;

  if (kind === "txt") {
    onStage?.("Reading TXT lines and paragraphs...");
    segments = await parseTxtSegments(file, documentId);
  } else if (kind === "docx") {
    onStage?.("Extracting DOCX paragraphs...");
    const result = await parseDocxSegments(file, documentId);
    segments = result.segments;
    notes.push(...result.notes);
  } else {
    const result = await parsePdfSegments(file, documentId, onStage);
    segments = result.segments;
    pageCount = result.pageCount;
    notes.push(...result.notes);
  }

  if (segments.length > PIPELINE_LIMITS.maxSegments) {
    throw new PipelineLimitError(
      `"${file.name}" produced ${segments.length} source segments, exceeding the ${PIPELINE_LIMITS.maxSegments} segment limit. ` +
        "The file was rejected before analysis and no content was truncated."
    );
  }

  const extraction: DocumentExtraction = {
    documentId,
    filename: file.name,
    kind,
    sizeBytes: file.size,
    pageCount,
    segments,
    notes,
    completed: true,
    error: undefined,
  };

  const failureReason = getExtractionFailureReason(extraction);
  if (failureReason) {
    extraction.completed = false;
    extraction.error = failureReason;
  }

  return extraction;
}

interface LineRecord {
  text: string;
  start: number;
  end: number;
  lineNumber: number;
}

function splitLinesWithOffsets(text: string): LineRecord[] {
  const lines: LineRecord[] = [];
  const newline = /\r?\n/g;
  let start = 0;
  let lineNumber = 1;
  let match: RegExpExecArray | null;

  while ((match = newline.exec(text)) !== null) {
    lines.push({ text: text.slice(start, match.index), start, end: newline.lastIndex, lineNumber });
    start = newline.lastIndex;
    lineNumber += 1;
  }

  lines.push({ text: text.slice(start), start, end: text.length, lineNumber });
  return lines;
}

async function parseTxtSegments(file: File, documentId: string): Promise<DocumentSegment[]> {
  const text = await file.text();

  if (text.length > PIPELINE_LIMITS.maxTotalCharacters) {
    throw new PipelineLimitError(
      `"${file.name}" contains ${text.length.toLocaleString()} characters, exceeding the ` +
        `${PIPELINE_LIMITS.maxTotalCharacters.toLocaleString()} character limit. ` +
        "The file was rejected before analysis and no content was truncated."
    );
  }

  const lines = splitLinesWithOffsets(text);
  const blocks: { start: number; end: number; lineStart: number; lineEnd: number; hasText: boolean }[] = [];
  let current: { start: number; end: number; lineStart: number; lineEnd: number; hasText: boolean } | null = null;

  for (const line of lines) {
    const hasText = line.text.trim().length > 0;
    if (!current) {
      current = { start: line.start, end: line.end, lineStart: line.lineNumber, lineEnd: line.lineNumber, hasText };
    } else {
      current.end = line.end;
      current.lineEnd = line.lineNumber;
      current.hasText = current.hasText || hasText;
    }

    if (!hasText) {
      blocks.push(current);
      current = null;
    }
  }

  if (current) blocks.push(current);

  if (blocks.length === 0) {
    const location: SegmentLocation = { kind: "txt-paragraph", paragraphIndex: 0, lineStart: 1, lineEnd: 1 };
    return [
      {
        documentId,
        filename: file.name,
        segmentId: createSegmentId(documentId, 0),
        text: "",
        location,
        extractionMethod: "txt-paragraphs",
        quality: { confidence: "high", characterCount: 0, note: "Empty TXT file." },
        state: "blank",
      },
    ];
  }

  return blocks.map((block, index) => {
    const location: SegmentLocation = {
      kind: "txt-paragraph",
      paragraphIndex: index,
      lineStart: block.lineStart,
      lineEnd: block.lineEnd,
    };
    const segmentText = text.slice(block.start, block.end);

    return {
      documentId,
      filename: file.name,
      segmentId: createSegmentId(documentId, index),
      text: segmentText,
      location,
      extractionMethod: "txt-paragraphs",
      quality: {
        confidence: "high",
        characterCount: segmentText.length,
        note: block.hasText
          ? "Plain text extracted directly from TXT paragraphs with line numbers."
          : "Blank line/paragraph.",
      },
      state: block.hasText ? "extracted" : "blank",
    };
  });
}

const DOCX_BLOCK_TAGS = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "BLOCKQUOTE", "PRE", "TR"]);
const DOCX_HEADING_TAGS = new Set(["H1", "H2", "H3", "H4", "H5", "H6"]);

interface DocxBlock {
  text: string;
  isHeading: boolean;
}

function collectDocxBlocks(node: ParentNode, output: DocxBlock[]): void {
  Array.from(node.childNodes).forEach((child) => {
    if (child.nodeType !== 1) return;
    const element = child as HTMLElement;
    if (DOCX_BLOCK_TAGS.has(element.tagName)) {
      if (element.tagName === "TR" && element.querySelector("p, h1, h2, h3, h4, h5, h6, li")) {
        collectDocxBlocks(element, output);
      } else {
        output.push({ text: element.textContent ?? "", isHeading: DOCX_HEADING_TAGS.has(element.tagName) });
      }
    } else {
      collectDocxBlocks(element, output);
    }
  });
}

async function parseDocxSegments(
  file: File,
  documentId: string
): Promise<{ segments: DocumentSegment[]; notes: string[] }> {
  const mammoth = await import("mammoth");
  const arrayBuffer = await file.arrayBuffer();
  const htmlResult = await mammoth.convertToHtml({ arrayBuffer });
  const notes: string[] = [];

  if (htmlResult.messages.length > 0) {
    notes.push(`DOCX conversion reported ${htmlResult.messages.length} note(s).`);
  }

  const parsedHtml = new DOMParser().parseFromString(htmlResult.value, "text/html");
  const blocks: DocxBlock[] = [];
  collectDocxBlocks(parsedHtml.body, blocks);

  let rawLines: string[] | null = null;
  if (blocks.length === 0) {
    const rawResult = await mammoth.extractRawText({ arrayBuffer });
    rawLines = rawResult.value.split("\n");
    notes.push("DOCX paragraph structure was unavailable; recovered text from flattened paragraphs.");
  }

  const source = rawLines ?? blocks.map((block) => block.text);
  let sectionIndex = 0;

  const segments = source.map((text, index) => {
    const isHeading = rawLines === null && blocks[index]?.isHeading === true;

    const location: SegmentLocation = {
      kind: "docx-paragraph",
      paragraphIndex: index,
      sectionIndex,
    };

    if (isHeading) sectionIndex += 1;
    const hasText = text.trim().length > 0;

    return {
      documentId,
      filename: file.name,
      segmentId: createSegmentId(documentId, index),
      text,
      location,
      extractionMethod: "docx-paragraphs" as const,
      quality: {
        confidence: rawLines === null ? ("high" as const) : ("medium" as const),
        characterCount: text.length,
        note: hasText
          ? rawLines === null
            ? "Extracted from DOCX paragraph structure using mammoth."
            : "Recovered from flattened DOCX text; exact paragraph formatting unavailable."
          : "Blank DOCX paragraph.",
      },
      state: hasText ? ("extracted" as const) : ("blank" as const),
    };
  });

  return { segments, notes };
}

async function renderPdfPageToCanvas(
  page: PDFPageProxy,
  viewport: { width: number; height: number }
): Promise<HTMLCanvasElement> {
  const scale = Math.min(2, 1600 / Math.max(viewport.width, viewport.height, 1));
  const renderViewport = page.getViewport({ scale: Math.max(0.5, scale) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(renderViewport.width));
  canvas.height = Math.max(1, Math.floor(renderViewport.height));

  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    throw new Error("Canvas rendering is unavailable for local OCR.");
  }

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: context, viewport: renderViewport }).promise;
  return canvas;
}

function hasVisibleInk(canvas: HTMLCanvasElement): boolean {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return false;

  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  let darkPixels = 0;
  let sampledPixels = 0;

  for (let offset = 0; offset < data.length; offset += 16) {
    if (data[offset + 3] === 0) continue;
    sampledPixels += 1;
    const luminance = 0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2];
    if (luminance < 200) darkPixels += 1;
  }

  return sampledPixels > 0 && darkPixels / sampledPixels > BLANK_INK_RATIO;
}

async function createLocalOcrWorker(): Promise<OcrWorkerLike> {
  const { createWorker } = await import("tesseract.js");
  return createWorker("eng");
}

async function parsePdfSegments(
  file: File,
  documentId: string,
  onStage?: ExtractionStageCallback
): Promise<{ segments: DocumentSegment[]; notes: string[]; pageCount: number }> {
  const pdfjsLib = await import("pdfjs-dist");
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const notes: string[] = [];

  try {
    const numPages = pdf.numPages;
    if (numPages > PIPELINE_LIMITS.maxPdfPages) {
      throw new PipelineLimitError(
        `"${file.name}" has ${numPages} pages, exceeding the supported ${PIPELINE_LIMITS.maxPdfPages} PDF page limit. ` +
          "The file was rejected before analysis and no content was truncated."
      );
    }

    const pageData: { pageNumber: number; text: string; meaningfulChars: number }[] = [];

    for (let pageNumber = 1; pageNumber <= numPages; pageNumber += 1) {
      onStage?.(`Extracting embedded text (page ${pageNumber} of ${numPages})...`);
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? `${item.str}${item.hasEOL ? "\n" : " "}` : ""))
        .join("");
      pageData.push({
        pageNumber,
        text,
        meaningfulChars: text.replace(/\s+/g, "").length,
      });
    }

    const ocrCandidateCount = pageData.filter(
      (entry) => entry.meaningfulChars < MIN_EMBEDDED_TEXT_CHARS
    ).length;

    if (ocrCandidateCount > PIPELINE_LIMITS.maxOcrPagesPerDocument) {
      throw new PipelineLimitError(
        `"${file.name}" has ${ocrCandidateCount} pages without usable embedded text, exceeding the ` +
          `${PIPELINE_LIMITS.maxOcrPagesPerDocument} local-OCR page limit. ` +
          "The file was rejected before analysis and no content was truncated."
      );
    }

    const segments: DocumentSegment[] = [];
    let ocrWorker: OcrWorkerLike | null = null;
    let ocrPagesProcessed = 0;

    try {
      for (const entry of pageData) {
        const location: SegmentLocation = {
          kind: "pdf-page",
          page: entry.pageNumber,
          totalPages: numPages,
        };
        const segmentId = createSegmentId(documentId, segments.length);

        if (entry.meaningfulChars >= MIN_EMBEDDED_TEXT_CHARS) {
          segments.push({
            documentId,
            filename: file.name,
            segmentId,
            text: entry.text,
            location,
            extractionMethod: "pdf-embedded-text",
            quality: {
              confidence: "high",
              characterCount: entry.text.length,
              note: "Embedded PDF text layer.",
            },
            state: "extracted",
          });
          continue;
        }

        onStage?.(`Checking scanned page ${entry.pageNumber} of ${numPages}...`);
        const page = await pdf.getPage(entry.pageNumber);
        const viewport = page.getViewport({ scale: 1 });
        const canvas = await renderPdfPageToCanvas(page, viewport);
        const inkDetected = hasVisibleInk(canvas);

        if (!inkDetected) {
          canvas.width = 0;
          canvas.height = 0;
          segments.push({
            documentId,
            filename: file.name,
            segmentId,
            text: "",
            location,
            extractionMethod: "pdf-blank-page",
            quality: {
              confidence: "high",
              characterCount: 0,
              note: "Blank page: no embedded text and no visible ink detected.",
            },
            state: "blank",
          });
          continue;
        }

        try {
          onStage?.(`Running local OCR on page ${entry.pageNumber} of ${numPages}...`);
          if (!ocrWorker) ocrWorker = await createLocalOcrWorker();
          ocrPagesProcessed += 1;
          const { data } = await ocrWorker.recognize(canvas);
          const ocrText = data.text ?? "";
          const confidence = Number.isFinite(data.confidence) ? data.confidence : 0;
          const readable = ocrText.replace(/\s+/g, "").length >= MIN_OCR_TEXT_CHARS;

          segments.push({
            documentId,
            filename: file.name,
            segmentId,
            text: ocrText,
            location,
            extractionMethod: "pdf-ocr",
            quality: {
              confidence: readable
                ? confidence >= MEDIUM_OCR_CONFIDENCE
                  ? "medium"
                  : "low"
                : "unreliable",
              characterCount: ocrText.length,
              ocrConfidence: Math.round(confidence),
              note: readable
                ? `OCR-derived text from scanned page ${entry.pageNumber} (local Tesseract.js confidence ${Math.round(confidence)}%). Verify against the original; optimized for printed text, not handwriting.`
                : `Local OCR could not produce reliable text from scanned page ${entry.pageNumber} (confidence ${Math.round(confidence)}%).`,
            },
            state: readable ? "extracted" : "ocr-failed",
            error: readable
              ? undefined
              : `Local OCR could not reliably read scanned page ${entry.pageNumber}.`,
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Unknown local OCR error";
          segments.push({
            documentId,
            filename: file.name,
            segmentId,
            text: "",
            location,
            extractionMethod: "pdf-ocr",
            quality: {
              confidence: "unreliable",
              characterCount: 0,
              note: `Local OCR failed on page ${entry.pageNumber}.`,
            },
            state: "ocr-failed",
            error: `Local OCR failed on page ${entry.pageNumber}: ${message}`,
          });
        } finally {
          canvas.width = 0;
          canvas.height = 0;
        }
      }
    } finally {
      if (ocrWorker) {
        await ocrWorker.terminate().catch(() => undefined);
      }
    }

    if (ocrPagesProcessed > 0) {
      notes.push(
        `${ocrPagesProcessed} scanned page(s) processed locally with Tesseract.js OCR; OCR-derived segments are labelled in the source coverage manifest.`
      );
    }

    return { segments, notes, pageCount: numPages };
  } finally {
    await pdf.destroy();
  }
}
