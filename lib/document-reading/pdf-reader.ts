import type { DocumentReaderOutput } from '@/lib/document-reading/document-reading.types';
import { extractTextFromPdfSyntax } from '@/lib/document-reading/pdf-text';

function buildLocalPdfOutput(
  text: string,
  pagesCount: number | null,
  fallback: 'local-pdf-text' | 'local-pdf-syntax',
): DocumentReaderOutput {
  return {
    text,
    markdown: text,
    provider: 'local-pdf',
    model: null,
    pagesCount,
    confidence: null,
    warnings: ['mistral_ocr_fallback'],
    metadata: {
      readerVersion: 4,
      readerPipeline: 'local-pdf-fallback',
      fallback,
    },
  };
}

export async function readPdfLocally(bytes: ArrayBuffer): Promise<DocumentReaderOutput> {
  try {
    const [{ PDFParse }, { CanvasFactory }] = await Promise.all([
      import('pdf-parse'),
      import('pdf-parse/worker'),
    ]);
    const parser = new PDFParse({
      data: new Uint8Array(bytes),
      CanvasFactory,
    });

    try {
      const result = await parser.getText();
      const text = result.text.trim();

      if (text) {
        return buildLocalPdfOutput(
          text,
          result.total || result.pages?.length || null,
          'local-pdf-text',
        );
      }
    } finally {
      await parser.destroy();
    }
  } catch {
    // Some official PDFs have a damaged xref or an unusual text layer. The
    // syntax fallback can still recover their visible text without executing
    // any embedded content.
  }

  const syntaxText = extractTextFromPdfSyntax(bytes);
  if (!syntaxText) {
    throw new Error('pdf_text_extraction_failed');
  }

  return buildLocalPdfOutput(syntaxText, null, 'local-pdf-syntax');
}
