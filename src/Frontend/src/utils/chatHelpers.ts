import type { ChatMessage, Conversation, UserSummary } from '../types/chat';

export function buildUserMap(users: UserSummary[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const user of users) {
    map.set(user.id, user.username);
  }
  return map;
}

export function resolveUsername(
  userId: string,
  userMap: Map<string, string>,
  currentUserId: string,
  currentUsername: string,
): string {
  if (userId === currentUserId) {
    return currentUsername;
  }
  return userMap.get(userId) ?? `usuário-${userId.slice(0, 6)}`;
}

export function getConversationTitle(
  conversation: Conversation,
  userMap: Map<string, string>,
  currentUserId: string,
  currentUsername: string,
): string {
  if (conversation.type === 'Group') {
    return conversation.name || 'Grupo sem nome';
  }
  const otherParticipant = conversation.participants.find(
    (participantId) => participantId !== currentUserId,
  );
  if (!otherParticipant) {
    return currentUsername;
  }
  return resolveUsername(otherParticipant, userMap, currentUserId, currentUsername);
}

export function getParticipantNames(
  conversation: Conversation,
  userMap: Map<string, string>,
  currentUserId: string,
  currentUsername: string,
): string[] {
  return conversation.participants.map((id) =>
    resolveUsername(id, userMap, currentUserId, currentUsername),
  );
}

export function mergeMessagesUnique(
  existing: ChatMessage[],
  incoming: ChatMessage[],
): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const msg of existing) {
    byId.set(msg.id, msg);
  }
  for (const msg of incoming) {
    byId.set(msg.id, msg);
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime(),
  );
}

export function getInitials(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return '?';
  const parts = trimmed.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
}

const timeFormatter = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
});

const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const shortDateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
});

export function formatMessageTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return timeFormatter.format(date);
}

export function formatMessageDay(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const todayKey = dateFormatter.format(now);
  const msgKey = dateFormatter.format(date);

  if (msgKey === todayKey) {
    return 'Hoje';
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (msgKey === dateFormatter.format(yesterday)) {
    return 'Ontem';
  }

  return msgKey;
}

export function formatConversationTimestamp(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const todayKey = dateFormatter.format(now);
  const targetKey = dateFormatter.format(date);

  if (targetKey === todayKey) {
    return timeFormatter.format(date);
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (targetKey === dateFormatter.format(yesterday)) {
    return 'Ontem';
  }

  return shortDateFormatter.format(date);
}

export function getConversationActivityTimestamp(
  conversation: Conversation,
  messages: ChatMessage[] | undefined,
): number {
  const lastMsg = messages && messages.length > 0 ? messages[messages.length - 1] : null;
  const iso = lastMsg ? lastMsg.sentAt : conversation.createdAt;
  const parsed = new Date(iso).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}
