import crypto from 'crypto';
import { getRuntimeStore, hydrateUserFromSupabase } from '@/lib/store';
import {
  createServerSupabaseAdminClient,
  isSupabaseServerConfigured,
} from '@/lib/supabase/server';
import type {
  SupportChatMessage,
  SupportTicketRecord,
  SupportTicketStatus,
} from '@/types/trading';

const globalForSupport = globalThis as unknown as {
  __nexcoinSupportTickets?: Map<string, SupportTicketRecord>;
};

function getMemoryTicketsMap(): Map<string, SupportTicketRecord> {
  if (!globalForSupport.__nexcoinSupportTickets) {
    globalForSupport.__nexcoinSupportTickets = new Map();
  }
  return globalForSupport.__nexcoinSupportTickets;
}

function sanitizeImageDataUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return null;
  }
  if (trimmed.length > 480_000) {
    return null;
  }
  return trimmed;
}

function normalizeTicketRow(row: Record<string, unknown>): SupportTicketRecord {
  const rawMsgs = Array.isArray(row.messages) ? row.messages : [];
  const messages: SupportChatMessage[] = rawMsgs
    .map((m): SupportChatMessage | null => {
      if (!m || typeof m !== 'object') return null;
      const item = m as Record<string, unknown>;
      return {
        id: String(item.id || crypto.randomUUID()),
        sender: item.sender === 'admin' ? 'admin' : 'user',
        senderName: String(item.senderName || (item.sender === 'admin' ? 'NexCoin Admin' : 'User')),
        text: String(item.text || ''),
        attachmentName: item.attachmentName ? String(item.attachmentName) : null,
        attachmentData: item.attachmentData ? String(item.attachmentData) : null,
        timestamp: String(item.timestamp || new Date().toISOString()),
      };
    })
    .filter((x): x is SupportChatMessage => Boolean(x));

  const statusRaw = String(row.status || 'OPEN').toUpperCase();
  const status: SupportTicketStatus =
    statusRaw === 'REPLIED' || statusRaw === 'RESOLVED' ? statusRaw : 'OPEN';

  return {
    id: String(row.id || crypto.randomUUID()),
    userId: String(row.user_id || row.userId || ''),
    userName: String(row.user_name || row.userName || 'Trader'),
    userEmail: String(row.user_email || row.userEmail || ''),
    subject: String(row.subject || 'General Support'),
    status,
    messages,
    createdAt: String(row.created_at || row.createdAt || new Date().toISOString()),
    updatedAt: String(row.updated_at || row.updatedAt || new Date().toISOString()),
  };
}

async function resolveUserIdentity(userId: string): Promise<{
  fullName: string;
  email: string;
}> {
  const runtime = getRuntimeStore();
  const cached = runtime.users.get(userId);
  if (cached) {
    return {
      fullName: cached.fullName || 'Trader',
      email: cached.email || '',
    };
  }
  const hydrated = await hydrateUserFromSupabase(userId);
  if (hydrated) {
    return {
      fullName: hydrated.fullName || 'Trader',
      email: hydrated.email || '',
    };
  }
  return { fullName: 'Trader', email: '' };
}

export async function getUserSupportTicket(
  userId: string
): Promise<SupportTicketRecord | null> {
  const memMap = getMemoryTicketsMap();

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const res = await supabase
        .from('support_tickets')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (!res.error && res.data) {
        const ticket = normalizeTicketRow(res.data as Record<string, unknown>);
        memMap.set(userId, ticket);
        return ticket;
      }
      if (!res.error && !res.data) {
        return memMap.get(userId) || null;
      }
    }
  }

  return memMap.get(userId) || null;
}

async function saveSupportTicket(ticket: SupportTicketRecord): Promise<SupportTicketRecord> {
  const memMap = getMemoryTicketsMap();
  memMap.set(ticket.userId, ticket);

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const res = await supabase
        .from('support_tickets')
        .upsert(
          {
            id: ticket.id,
            user_id: ticket.userId,
            user_name: ticket.userName,
            user_email: ticket.userEmail,
            subject: ticket.subject,
            status: ticket.status,
            messages: ticket.messages,
            created_at: ticket.createdAt,
            updated_at: ticket.updatedAt,
          },
          { onConflict: 'user_id' }
        )
        .select('*')
        .maybeSingle();

      if (!res.error && res.data) {
        const saved = normalizeTicketRow(res.data as Record<string, unknown>);
        memMap.set(saved.userId, saved);
        return saved;
      }
    }
  }

  return ticket;
}

export async function appendUserSupportMessage(params: {
  userId: string;
  subject?: string;
  text: string;
  attachmentName?: string | null;
  attachmentData?: string | null;
}): Promise<SupportTicketRecord> {
  const cleanText = params.text.trim().slice(0, 2000);
  const safeAttachmentData = sanitizeImageDataUrl(params.attachmentData);
  const safeAttachmentName = params.attachmentName
    ? params.attachmentName.trim().slice(0, 120)
    : null;

  if (!cleanText && !safeAttachmentName && !safeAttachmentData) {
    throw new Error('Please write a message or attach a screenshot before sending.');
  }

  const identity = await resolveUserIdentity(params.userId);
  const existing = await getUserSupportTicket(params.userId);
  const nowIso = new Date().toISOString();

  const nextMessage: SupportChatMessage = {
    id: `msg_${crypto.randomBytes(6).toString('hex')}`,
    sender: 'user',
    senderName: identity.fullName,
    text: cleanText || (safeAttachmentName ? `Attached screenshot: ${safeAttachmentName}` : 'Attachment'),
    attachmentName: safeAttachmentName,
    attachmentData: safeAttachmentData,
    timestamp: nowIso,
  };

  const nextTicket: SupportTicketRecord = existing
    ? {
        ...existing,
        userName: identity.fullName || existing.userName,
        userEmail: identity.email || existing.userEmail,
        subject: params.subject?.trim().slice(0, 100) || existing.subject,
        status: 'OPEN',
        messages: [...existing.messages.slice(-79), nextMessage],
        updatedAt: nowIso,
      }
    : {
        id: crypto.randomUUID(),
        userId: params.userId,
        userName: identity.fullName,
        userEmail: identity.email,
        subject: params.subject?.trim().slice(0, 100) || 'Customer Support',
        status: 'OPEN',
        messages: [nextMessage],
        createdAt: nowIso,
        updatedAt: nowIso,
      };

  return saveSupportTicket(nextTicket);
}

export async function listAllSupportTicketsForAdmin(): Promise<SupportTicketRecord[]> {
  const memMap = getMemoryTicketsMap();

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const res = await supabase
        .from('support_tickets')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(200);

      if (!res.error && res.data) {
        const dbTickets = res.data.map((r) =>
          normalizeTicketRow(r as Record<string, unknown>)
        );
        const merged = new Map<string, SupportTicketRecord>();
        for (const t of dbTickets) {
          merged.set(t.userId, t);
          memMap.set(t.userId, t);
        }
        for (const [uid, t] of memMap.entries()) {
          if (!merged.has(uid)) {
            merged.set(uid, t);
          }
        }
        return Array.from(merged.values()).sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      }
    }
  }

  return Array.from(memMap.values()).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export async function adminReplySupportTicket(params: {
  userId: string;
  adminEmail?: string;
  text: string;
}): Promise<SupportTicketRecord> {
  const cleanText = params.text.trim().slice(0, 2000);
  if (!cleanText) {
    throw new Error('Reply message cannot be empty.');
  }

  const identity = await resolveUserIdentity(params.userId);
  const existing = await getUserSupportTicket(params.userId);
  const nowIso = new Date().toISOString();

  const replyMsg: SupportChatMessage = {
    id: `adm_${crypto.randomBytes(6).toString('hex')}`,
    sender: 'admin',
    senderName: 'NexCoin Support Admin',
    text: cleanText,
    timestamp: nowIso,
  };

  const nextTicket: SupportTicketRecord = existing
    ? {
        ...existing,
        status: 'REPLIED',
        messages: [...existing.messages.slice(-79), replyMsg],
        updatedAt: nowIso,
      }
    : {
        id: crypto.randomUUID(),
        userId: params.userId,
        userName: identity.fullName,
        userEmail: identity.email,
        subject: 'Admin Direct Message',
        status: 'REPLIED',
        messages: [replyMsg],
        createdAt: nowIso,
        updatedAt: nowIso,
      };

  return saveSupportTicket(nextTicket);
}

export async function adminUpdateSupportStatus(params: {
  userId: string;
  status: SupportTicketStatus;
}): Promise<SupportTicketRecord> {
  const existing = await getUserSupportTicket(params.userId);
  if (!existing) {
    throw new Error('Support ticket not found for this user.');
  }
  const nowIso = new Date().toISOString();
  return saveSupportTicket({
    ...existing,
    status: params.status,
    updatedAt: nowIso,
  });
}
