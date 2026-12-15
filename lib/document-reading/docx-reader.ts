import mammoth from 'mammoth';

import type { DocumentReaderOutput } from '@/lib/document-reading/document-reading.types';

export async function readDocx(bytes: ArrayBuffer): Promise<DocumentReaderOutput> {
  const result = await mammoth.extractRawText({
    buffer: Buffer.from(bytes),
  });
  const text = result.value.replace(/\s+/g, ' ').trim();

  if (!text) {
    throw new Error('document_read_failed');
  }

  return {
    text,
    markdown: text,
    provider: 'docx-parser',
    model: 'mammoth',
    pagesCount: null,
    confidence: null,
    warnings: result.messages.map((message) => message.message).filter(Boolean),
    metadata: {
      sections: [{ index: 1, name: 'Documento' }],
      messages: result.messages,
    },
  };
}
