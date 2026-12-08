import { connection } from 'next/server';
import { marketFeed } from '@/lib/market-feed';

export const maxDuration = 60;

/**
 * Server-Sent Events (SSE) Live Market Stream
 * Pushes updated real-time crypto spot tickers and sparklines.
 * Closes gracefully before serverless execution limits so EventSource reconnects cleanly.
 */
export async function GET(request: Request) {
  await connection();
  const encoder = new TextEncoder();

  await marketFeed.ensureFreshSnapshot();

  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let maxAgeTimer: ReturnType<typeof setTimeout> | null = null;

  const cleanup = () => {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
    if (heartbeat) {
      clearInterval(heartbeat);
      heartbeat = null;
    }
    if (maxAgeTimer) {
      clearTimeout(maxAgeTimer);
      maxAgeTimer = null;
    }
  };

  const stream = new ReadableStream({
    start(controller) {
      const sendSnapshot = () => {
        const snapshot = marketFeed.getMarketSnapshot();
        const payload = `event: tick\ndata: ${JSON.stringify(snapshot)}\n\n`;
        controller.enqueue(encoder.encode(payload));
      };

      sendSnapshot();

      unsubscribe = marketFeed.subscribeTicks((snapshot) => {
        try {
          const payload = `event: tick\ndata: ${JSON.stringify(snapshot)}\n\n`;
          controller.enqueue(encoder.encode(payload));
        } catch {
          cleanup();
        }
      });

      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': keepalive\n\n'));
        } catch {
          cleanup();
        }
      }, 15000);

      maxAgeTimer = setTimeout(() => {
        cleanup();
        try {
          controller.close();
        } catch {
          // Already closed
        }
      }, 45000);

      request.signal.addEventListener('abort', () => {
        cleanup();
        try {
          controller.close();
        } catch {
          // Already closed
        }
      });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
