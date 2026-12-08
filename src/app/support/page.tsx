'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Headphones,
  Lock,
  Paperclip,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useMarket } from '@/components/MarketProvider';
import { BRAND_CONFIG } from '@/config/brand';
import type { SupportTicketRecord } from '@/types/trading';

const QUICK_TOPICS = [
  { id: 'deposit', label: 'Deposit Verification' },
  { id: 'withdrawal', label: 'Withdrawal Status' },
  { id: 'p2p', label: 'P2P Order Help' },
  { id: 'kyc', label: 'KYC Review' },
  { id: 'security', label: 'Account Security' },
  { id: 'general', label: 'Other Inquiry' },
];

async function readCompressedImageDataUrl(file: File): Promise<string | null> {
  if (!file.type.startsWith('image/')) return null;
  const bitmap = await createImageBitmap(file);
  const maxDim = 900;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    return null;
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.78);
}

function SupportContent() {
  const searchParams = useSearchParams();
  const initialTopic = searchParams.get('topic') || '';
  const { portfolio } = useMarket();
  const attachRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const [ticket, setTicket] = useState<SupportTicketRecord | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [inputText, setInputText] = useState(
    initialTopic ? `Need assistance with ${initialTopic}: ` : ''
  );
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [attachmentData, setAttachmentData] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchTicket = useCallback(async (silent = false) => {
    try {
      const res = await fetch('/api/support', { cache: 'no-store' });
      if (res.status === 401) {
        setAuthRequired(true);
        setTicket(null);
        return;
      }
      if (res.ok) {
        const json = (await res.json()) as {
          authenticated: boolean;
          ticket: SupportTicketRecord | null;
        };
        setAuthRequired(!json.authenticated);
        setTicket(json.ticket || null);
      }
    } catch {
      if (!silent) {
        setErrorMsg('Unable to sync live support messages right now.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/support', { cache: 'no-store' })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) {
          setAuthRequired(true);
          setTicket(null);
          return;
        }
        if (res.ok) {
          const json = (await res.json()) as {
            authenticated: boolean;
            ticket: SupportTicketRecord | null;
          };
          setAuthRequired(!json.authenticated);
          setTicket(json.ticket || null);
        }
      })
      .catch(() => {
        if (active) setErrorMsg('Unable to sync live support messages right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const interval = setInterval(() => {
      void fetchTicket(true);
    }, 3000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [fetchTicket, portfolio?.authenticated]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [ticket?.messages.length]);

  const sendMessageToAdmin = async (payload: {
    topic?: string;
    message?: string;
  }) => {
    const cleanMsg = (payload.message || '').trim();
    if (!cleanMsg && !payload.topic && !attachmentName) return;

    setSending(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: payload.topic,
          message: cleanMsg,
          attachmentName,
          attachmentData,
        }),
      });
      const json = await res.json();
      if (res.status === 401) {
        setAuthRequired(true);
        setErrorMsg('Please sign in first to chat with Admin Support.');
        return;
      }
      if (!res.ok) {
        setErrorMsg(json.error || 'Failed to send message to Support Admin.');
        return;
      }
      setTicket(json.ticket || null);
      setInputText('');
      setAttachmentName(null);
      setAttachmentData(null);
    } catch {
      setErrorMsg('Network error sending message. Please retry.');
    } finally {
      setSending(false);
    }
  };

  const messages = ticket?.messages || [];

  return (
    <div className="mx-auto flex min-h-[calc(100vh-180px)] max-w-2xl flex-col px-4 py-4 sm:py-6">
      <div className="flex flex-1 flex-col overflow-hidden rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] shadow-2xl">
        {/* Top Live Admin Support Header */}
        <div className="flex items-center justify-between border-b border-[var(--ct-border)] px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              aria-label="Back"
              className="rounded-xl p-1 text-[var(--ct-text)] hover:bg-[var(--ct-card)]"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <div className="text-sm font-extrabold text-[var(--ct-text)]">
                Live Admin Support Desk
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--ct-text-dim)]">
                <span className="h-2 w-2 rounded-full bg-[#0ECB81]" />
                <span>
                  {BRAND_CONFIG.companyName} Support Team • Real Human Replies
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {ticket && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
                  ticket.status === 'REPLIED'
                    ? 'bg-emerald-500/15 text-[var(--ct-bull)]'
                    : ticket.status === 'RESOLVED'
                      ? 'bg-slate-500/15 text-[var(--ct-text-muted)]'
                      : 'bg-amber-500/15 text-amber-500'
                }`}
              >
                {ticket.status === 'REPLIED' ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <Clock className="h-3 w-3" />
                )}
                {ticket.status === 'OPEN'
                  ? 'Awaiting Admin'
                  : ticket.status === 'REPLIED'
                    ? 'Admin Replied'
                    : 'Resolved'}
              </span>
            )}
            <button
              type="button"
              title="Refresh messages"
              aria-label="Refresh support thread"
              onClick={() => fetchTicket(false)}
              className="rounded-xl p-2 text-[var(--ct-text-muted)] hover:bg-[var(--ct-card)] hover:text-[var(--ct-text)]"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Auth Gate or Chat Thread */}
        {loading ? (
          <div className="flex flex-1 items-center justify-center p-8 text-xs text-[var(--ct-text-muted)]">
            Connecting to {BRAND_CONFIG.companyName} Admin Support Desk...
          </div>
        ) : authRequired ? (
          <div className="flex flex-1 flex-col items-center justify-center space-y-4 p-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FCD535]/20 text-[#8F6B00] dark:text-[#FCD535]">
              <Lock className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-extrabold text-[var(--ct-text)]">
                Sign In to Message Admin Support
              </h1>
              <p className="mx-auto max-w-sm text-xs leading-relaxed text-[var(--ct-text-muted)]">
                All support chats go directly to a verified {BRAND_CONFIG.companyName} Administrator linked to your account, deposits, P2P orders, and KYC status.
              </p>
            </div>
            <Link
              href="/auth/login"
              className="inline-flex items-center gap-2 rounded-xl bg-[#FCD535] px-5 py-2.5 text-xs font-extrabold text-[#181A20] hover:bg-[#F0B90B]"
            >
              Log In to Start Live Chat
            </Link>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {errorMsg && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-[var(--ct-bear)]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <h1 className="text-xl font-extrabold text-[var(--ct-text)]">
                  {BRAND_CONFIG.companyName} Support Desk
                </h1>
                <p className="text-xs text-[var(--ct-text-dim)]">
                  Direct 1-on-1 conversation with a platform Administrator • Messages appear live in both portals.
                </p>
              </div>

              {/* Topic Selector Starter */}
              <div className="flex items-start gap-3">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--ct-border)] bg-[var(--ct-card)] font-mono text-[11px] font-extrabold text-[var(--ct-text)]">
                  ADM
                </div>
                <div className="flex-1 space-y-3">
                  <div>
                    <div className="text-[11px] font-semibold text-[var(--ct-text-dim)]">
                      {BRAND_CONFIG.companyName} Admin Desk
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--ct-text)]">
                      Select a category below or write your message directly to our Administrator. Include your Order ID, UTR reference, or screenshot if applicable.
                    </p>
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] shadow-sm">
                    <div className="grid grid-cols-2 divide-x divide-y divide-[var(--ct-border)]">
                      {QUICK_TOPICS.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          disabled={sending}
                          onClick={() => sendMessageToAdmin({ topic: t.label })}
                          className="px-4 py-3 text-left text-xs font-semibold text-[var(--ct-text)] transition hover:bg-[var(--ct-card)]"
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() =>
                        sendMessageToAdmin({
                          topic: 'Priority Admin Review',
                          message:
                            'Hello Admin, I need direct assistance with my account or transaction.',
                        })
                      }
                      className="flex w-full items-center gap-2 border-t border-[var(--ct-border)] bg-[var(--ct-card)]/70 px-4 py-3 text-left text-xs font-bold text-[var(--ct-text)] transition hover:bg-[var(--ct-card)]"
                    >
                      <Headphones className="h-4 w-4 text-[#F0B90B]" />
                      <span>Ping Admin for Live Review</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Persisted User <-> Admin Conversation Messages */}
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 ${
                    msg.sender === 'user' ? 'justify-end' : ''
                  }`}
                >
                  {msg.sender === 'admin' && (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 font-mono text-[10px] font-extrabold text-[var(--ct-bull)]">
                      ADM
                    </div>
                  )}
                  <div
                    className={`max-w-[85%] space-y-2 rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                      msg.sender === 'user'
                        ? 'bg-[#FCD535] font-semibold text-[#181A20]'
                        : 'border border-emerald-500/30 bg-[var(--ct-card)] text-[var(--ct-text)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-[10px] opacity-75">
                      <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wide">
                        {msg.sender === 'admin' && (
                          <ShieldCheck className="h-3 w-3 text-[var(--ct-bull)]" />
                        )}
                        {msg.sender === 'admin' ? msg.senderName : 'You'}
                      </span>
                      <span className="font-mono">
                        {new Date(msg.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="whitespace-pre-wrap">{msg.text}</div>
                    {msg.attachmentData && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={msg.attachmentData}
                        alt={msg.attachmentName || 'User attachment'}
                        className="max-h-52 rounded-xl border border-black/15 object-contain"
                      />
                    )}
                    {msg.attachmentName && !msg.attachmentData && (
                      <div className="inline-flex items-center gap-1 rounded-lg bg-black/10 px-2 py-1 font-mono text-[10px]">
                        <Paperclip className="h-3 w-3" />
                        {msg.attachmentName}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {ticket && ticket.status === 'OPEN' && messages.length > 0 && (
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-center text-[11px] font-semibold text-amber-500">
                  Delivered to {BRAND_CONFIG.companyName} Admin Inbox • Waiting for Admin response (updates live)
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            {/* Bottom Live Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessageToAdmin({ message: inputText });
              }}
              className="border-t border-[var(--ct-border)] bg-[var(--ct-surface)] p-3.5"
            >
              {attachmentName && (
                <div className="mb-2 inline-flex items-center gap-2 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-1 text-[11px] text-[var(--ct-text)]">
                  <Paperclip className="h-3 w-3 text-[#F0B90B]" />
                  <span>{attachmentName}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachmentName(null);
                      setAttachmentData(null);
                    }}
                    aria-label="Remove attachment"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  ref={attachRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      try {
                        const dataUrl = await readCompressedImageDataUrl(file);
                        if (!dataUrl) {
                          setErrorMsg('Please attach a valid JPG, PNG, or WEBP screenshot.');
                        } else {
                          setAttachmentName(file.name);
                          setAttachmentData(dataUrl);
                          setErrorMsg(null);
                        }
                      } catch {
                        setErrorMsg('Could not read selected image file.');
                      }
                    }
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <div className="flex flex-1 items-center gap-2 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3.5 py-2.5 focus-within:border-[#FCD535]">
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder={`Write to ${BRAND_CONFIG.companyName} Support Admin...`}
                    className="w-full bg-transparent text-xs text-[var(--ct-text)] placeholder-[var(--ct-text-dim)] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => attachRef.current?.click()}
                    aria-label="Attach screenshot"
                    title="Attach image proof"
                    className="text-[var(--ct-text-dim)] hover:text-[var(--ct-text)]"
                  >
                    <Paperclip className="h-4 w-4" />
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={sending || (!inputText.trim() && !attachmentName)}
                  aria-label="Send message to Admin"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FCD535] text-[#181A20] shadow-sm transition hover:bg-[#F0B90B] disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

export default function SupportPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-4 py-16 text-center text-xs text-[var(--ct-text-muted)]">
          Loading {BRAND_CONFIG.companyName} Support Desk...
        </div>
      }
    >
      <SupportContent />
    </Suspense>
  );
}
