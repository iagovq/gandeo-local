import { parseOffice } from 'officeparser';

import type { DocumentReaderOutput } from '@/lib/document-reading/document-reading.types';

export async function readPptx(bytes: ArrayBuffer): Promise<DocumentReaderOutput> {
  try {
    const ast = await parseOffice(Buffer.from(bytes), { fileType: 'pptx' });
    const text = ast.toText();
    
    if (!text || !text.trim()) {
      throw new Error('document_read_failed');
    }

    return {
      text: text.replace(/\s+/g, ' ').trim(),
      markdown: text.trim(),
      provider: 'officeparser',
      model: 'pptx',
      pagesCount: null,
      confidence: null,
      warnings: [],
      metadata: {
        sections: [{ index: 1, name: 'Presentación' }],
      },
    };
  } catch {
    throw new Error('document_read_failed');
  }
}
