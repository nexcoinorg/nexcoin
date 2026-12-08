import { NextResponse } from 'next/server';
import { getActiveUserIdFromSession } from '@/lib/session';
import { getPortfolioSnapshot } from '@/lib/store';
import {
  appendUserSupportMessage,
  getUserSupportTicket,
} from '@/lib/support-store';

export async function GET() {
  try {
    const userId = await getActiveUserIdFromSession();
    if (!userId) {
      return NextResponse.json(
        {
          authenticated: false,
          ticket: null,
          error: 'Please sign in to access live customer support.',
        },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const [portfolio, ticket] = await Promise.all([
      getPortfolioSnapshot(userId),
      getUserSupportTicket(userId),
    ]);

    if (!portfolio.authenticated || !portfolio.user) {
      return NextResponse.json(
        {
          authenticated: false,
          ticket: null,
          error: 'Session expired. Please sign in again.',
        },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      {
        authenticated: true,
        user: {
          id: portfolio.user.id,
          fullName: portfolio.user.fullName,
          email: portfolio.user.email,
          kycStatus: portfolio.user.kycStatus,
        },
        ticket,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to load support chat.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const userId = await getActiveUserIdFromSession();
    if (!userId) {
      return NextResponse.json(
        { error: 'Please sign in before messaging Customer Support.' },
        { status: 401 }
      );
    }

    const body = (await request.json()) as {
      topic?: string;
      message?: string;
      attachmentName?: string | null;
      attachmentData?: string | null;
    };

    const topicText = body.topic?.trim();
    const rawMessage = body.message?.trim() || '';
    const textToSend =
      rawMessage ||
      (topicText ? `Requesting Admin assistance regarding: ${topicText}` : '');

    const ticket = await appendUserSupportMessage({
      userId,
      subject: topicText || undefined,
      text: textToSend,
      attachmentName: body.attachmentName || null,
      attachmentData: body.attachmentData || null,
    });

    return NextResponse.json(
      {
        success: true,
        ticket,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not send message.' },
      { status: 400 }
    );
  }
}
