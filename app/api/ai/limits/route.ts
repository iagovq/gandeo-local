import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getChatbotRemainingLimit } from '@/lib/ai/ai-limits.service';
import { getDocumentAnalysisQuotaForUser } from '@/lib/ai/document-analysis-quota.service';

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Internal Server Error';
}

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [limits, documentAnalysis] = await Promise.all([
      getChatbotRemainingLimit(user.id),
      getDocumentAnalysisQuotaForUser(user.id),
    ]);

    return NextResponse.json({ ...limits, documentAnalysis });
  } catch (error: unknown) {
    console.error('Limits API Error:', error);
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
}
