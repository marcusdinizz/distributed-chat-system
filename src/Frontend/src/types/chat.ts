export interface AuthSession {
  userId: string;
  username: string;
  token: string;
}

export interface UserSummary {
  id: string;
  username: string;
}

export type ConversationType = 'Direct' | 'Group';

export interface Conversation {
  id: string;
  type: ConversationType;
  name: string;
  participants: string[];
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderUsername: string;
  content: string;
  sentAt: string;
}

export type ConnectionStatus =
  | 'connected'
  | 'connecting'
  | 'reconnecting'
  | 'disconnected';
