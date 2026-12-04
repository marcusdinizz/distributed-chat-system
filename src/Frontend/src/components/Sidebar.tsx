import { useState } from 'react';
import type {
  AuthSession,
  ChatMessage,
  ConnectionStatus,
  Conversation,
} from '../types/chat';
import {
  formatConversationTimestamp,
  getConversationTitle,
  getInitials,
} from '../utils/chatHelpers';

interface SidebarProps {
  session: AuthSession;
  conversations: Conversation[];
  selectedConversationId: string | null;
  messagesByConversation: Record<string, ChatMessage[]>;
  userMap: Map<string, string>;
  unreadCounts: Record<string, number>;
  connectionStatus: ConnectionStatus;
  onSelectConversation: (conversationId: string) => void;
  onOpenNewDirect: () => void;
  onOpenCreateGroup: () => void;
  onOpenBroadcast: () => void;
  highContrast: boolean;
  onToggleHighContrast: () => void;
  onReconnect: () => void;
  onLogout: () => void;
}

const STATUS_META: Record<
  ConnectionStatus,
  { label: string; badgeClass: string; symbol: string }
> = {
  connected: {
    label: 'Conectado',
    badgeClass: 'status-connected',
    symbol: '●',
  },
  connecting: {
    label: 'Conectando...',
    badgeClass: 'status-connecting',
    symbol: '◌',
  },
  reconnecting: {
    label: 'Reconectando em outra réplica...',
    badgeClass: 'status-reconnecting',
    symbol: '↻',
  },
  disconnected: {
    label: 'Desconectado',
    badgeClass: 'status-disconnected',
    symbol: '✕',
  },
};

export function Sidebar({
  session,
  conversations,
  selectedConversationId,
  messagesByConversation,
  userMap,
  unreadCounts,
  connectionStatus,
  onSelectConversation,
  onOpenNewDirect,
  onOpenCreateGroup,
  onOpenBroadcast,
  highContrast,
  onToggleHighContrast,
  onReconnect,
  onLogout,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const statusInfo = STATUS_META[connectionStatus];
  const isConnected = connectionStatus === 'connected';

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const visibleConversations = conversations.filter((conv) => {
    if (!normalizedSearch) return true;
    const title = getConversationTitle(
      conv,
      userMap,
      session.userId,
      session.username,
    );
    return title.toLowerCase().includes(normalizedSearch);
  });

  return (
    <main className="inbox-view">
      <header className="inbox-header">
        <div className="user-identity">
          <span className="avatar avatar-self" aria-hidden="true">
            {getInitials(session.username)}
          </span>
          <div className="user-identity-text">
            <h1 className="inbox-heading">Conversas</h1>
            <span className="user-name" title={session.username}>
              {session.username}
            </span>
          </div>
        </div>

        <div className="inbox-header-actions">
          <button
            type="button"
            className={`btn-ghost btn-contrast ${highContrast ? 'is-active' : ''}`}
            aria-pressed={highContrast}
            onClick={onToggleHighContrast}
            title="Alternar modo alto contraste"
          >
            <span aria-hidden="true">◐</span> Alto Contraste
          </button>
          <button
            type="button"
            className="btn-ghost btn-logout"
            onClick={onLogout}
          >
            Sair
          </button>
        </div>
      </header>

      <div
        className={`ws-status-bar ${statusInfo.badgeClass}`}
        role="status"
        aria-live="polite"
      >
        <span className="ws-status-dot" aria-hidden="true">
          {statusInfo.symbol}
        </span>
        <span className="ws-status-text">{statusInfo.label}</span>
        {connectionStatus === 'disconnected' && (
          <button
            type="button"
            className="ws-reconnect-btn"
            onClick={onReconnect}
          >
            Reconectar
          </button>
        )}
      </div>

      <div className="inbox-toolbar">
        <search className="inbox-search">
          <label htmlFor="conversation-search" className="visually-hidden">
            Pesquisar conversa
          </label>
          <input
            id="conversation-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar conversa..."
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </search>

        <div className="inbox-actions">
          <button
            type="button"
            className="btn-action"
            onClick={onOpenNewDirect}
          >
            <span aria-hidden="true">+</span> Nova Conversa
          </button>
          <button
            type="button"
            className="btn-action"
            onClick={onOpenCreateGroup}
          >
            <span aria-hidden="true">+</span> Novo Grupo
          </button>
          <button
            type="button"
            className="btn-action btn-broadcast"
            onClick={onOpenBroadcast}
            disabled={!isConnected}
            title={
              isConnected
                ? 'Enviar uma mesma mensagem para vários contatos individualmente'
                : 'Aguarde a conexão WebSocket para enviar uma transmissão'
            }
          >
            <span aria-hidden="true">↗</span> Broadcast
          </button>
        </div>
      </div>

      <nav className="conversation-nav" aria-label="Lista de conversas">
        {visibleConversations.length === 0 ? (
          <div className="inbox-empty">
            <div className="empty-illustration" aria-hidden="true">
              💬
            </div>
            <p className="inbox-empty-title">
              {conversations.length === 0
                ? 'Nenhuma conversa ainda'
                : 'Nenhuma conversa encontrada'}
            </p>
            <p className="inbox-empty-hint">
              {conversations.length === 0
                ? 'Inicie uma nova conversa ou crie um grupo para começar.'
                : 'Tente buscar por outro nome.'}
            </p>
            {conversations.length === 0 && (
              <div className="empty-state-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={onOpenNewDirect}
                >
                  + Nova Conversa
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={onOpenCreateGroup}
                >
                  + Novo Grupo
                </button>
              </div>
            )}
          </div>
        ) : (
          <ul className="conversation-list" role="list">
            {visibleConversations.map((conv) => {
              const title = getConversationTitle(
                conv,
                userMap,
                session.userId,
                session.username,
              );
              const isSelected = conv.id === selectedConversationId;
              const unread = unreadCounts[conv.id] ?? 0;
              const isGroup = conv.type === 'Group';
              const convMessages = messagesByConversation[conv.id];
              const lastMessage =
                convMessages && convMessages.length > 0
                  ? convMessages[convMessages.length - 1]
                  : null;

              const timestampLabel = formatConversationTimestamp(
                lastMessage ? lastMessage.sentAt : conv.createdAt,
              );

              const previewText = lastMessage
                ? lastMessage.senderId === 'system'
                  ? lastMessage.content
                  : `${lastMessage.senderId === session.userId ? 'Você' : lastMessage.senderUsername}: ${lastMessage.content}`
                : isGroup
                  ? `Grupo · ${conv.participants.length} participantes`
                  : 'Toque para enviar uma mensagem';

              return (
                <li key={conv.id}>
                  <button
                    type="button"
                    className={`conversation-item ${isSelected ? 'is-selected' : ''}`}
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => onSelectConversation(conv.id)}
                  >
                    <span
                      className={`avatar ${isGroup ? 'avatar-group' : 'avatar-direct'}`}
                      aria-hidden="true"
                    >
                      {isGroup ? '#' : getInitials(title)}
                    </span>
                    <span className="conversation-content">
                      <span className="conversation-top-row">
                        <span className="conversation-name">{title}</span>
                        {timestampLabel && (
                          <span
                            className={`conversation-time ${unread > 0 ? 'has-unread' : ''}`}
                          >
                            {timestampLabel}
                          </span>
                        )}
                      </span>
                      <span className="conversation-bottom-row">
                        <span className="conversation-preview">
                          {previewText}
                        </span>
                        {unread > 0 && (
                          <span
                            className="unread-badge"
                            aria-label={`${unread} novas mensagens`}
                          >
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>
    </main>
  );
}
