import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type {
  AuthSession,
  ChatMessage,
  ConnectionStatus,
  Conversation,
} from '../types/chat';
import {
  formatMessageDay,
  formatMessageTime,
  getConversationTitle,
  getInitials,
  getParticipantNames,
} from '../utils/chatHelpers';
import { ModalDialog } from './ModalDialog';

interface ChatAreaProps {
  session: AuthSession;
  conversation: Conversation;
  messages: ChatMessage[];
  userMap: Map<string, string>;
  connectionStatus: ConnectionStatus;
  isLoadingMessages: boolean;
  messagesError: string | null;
  onSendMessage: (conversationId: string, content: string) => Promise<void>;
  onRetryLoadMessages: (conversationId: string) => void;
  onOpenAddMember: () => void;
  onLeaveGroup: (conversationId: string) => Promise<void>;
  highContrast: boolean;
  onToggleHighContrast: () => void;
  onBackToList: () => void;
  onReconnect: () => void;
}

const STATUS_BADGE: Record<
  ConnectionStatus,
  { label: string; className: string; symbol: string }
> = {
  connected: {
    label: 'Conectado',
    className: 'status-connected',
    symbol: '●',
  },
  connecting: {
    label: 'Conectando...',
    className: 'status-connecting',
    symbol: '◌',
  },
  reconnecting: {
    label: 'Reconectando em outra réplica...',
    className: 'status-reconnecting',
    symbol: '↻',
  },
  disconnected: {
    label: 'Desconectado',
    className: 'status-disconnected',
    symbol: '✕',
  },
};

export function ChatArea({
  session,
  conversation,
  messages,
  userMap,
  connectionStatus,
  isLoadingMessages,
  messagesError,
  onSendMessage,
  onRetryLoadMessages,
  onOpenAddMember,
  onLeaveGroup,
  highContrast,
  onToggleHighContrast,
  onBackToList,
  onReconnect,
}: ChatAreaProps) {
  const [draft, setDraft] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isConnected = connectionStatus === 'connected';
  const statusInfo = STATUS_BADGE[connectionStatus];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [conversation.id, messages.length]);

  async function submitMessage() {
    if (!isConnected || isSending) return;
    const content = draft.trim();
    if (!content) return;

    setIsSending(true);
    setSendError(null);
    try {
      await onSendMessage(conversation.id, content);
      setDraft('');
      inputRef.current?.focus();
    } catch (err) {
      setSendError(
        err instanceof Error
          ? err.message
          : 'Não foi possível enviar a mensagem. Tente novamente.',
      );
    } finally {
      setIsSending(false);
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitMessage();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submitMessage();
    }
  }

  async function handleConfirmLeave() {
    setIsLeaving(true);
    setLeaveError(null);
    try {
      await onLeaveGroup(conversation.id);
      setConfirmLeaveOpen(false);
    } catch (err) {
      setLeaveError(
        err instanceof Error
          ? err.message
          : 'Não foi possível sair do grupo. Tente novamente.',
      );
      setIsLeaving(false);
    }
  }

  const title = getConversationTitle(
    conversation,
    userMap,
    session.userId,
    session.username,
  );
  const participantNames = getParticipantNames(
    conversation,
    userMap,
    session.userId,
    session.username,
  );
  const isGroup = conversation.type === 'Group';

  const composerPlaceholder = !isConnected
    ? connectionStatus === 'reconnecting'
      ? 'Reconectando em outra réplica...'
      : connectionStatus === 'connecting'
        ? 'Conectando ao WebSocket...'
        : 'Desconectado — aguardando conexão WebSocket...'
    : 'Digite uma mensagem';

  return (
    <main className="chat-main">
      <header className="chat-header">
        <div className="chat-header-left">
          <button
            type="button"
            className="btn-back"
            onClick={onBackToList}
            aria-label="Voltar para a lista de conversas"
          >
            <span aria-hidden="true">←</span>
            <span className="btn-back-label">Conversas</span>
          </button>
          <span
            className={`avatar ${isGroup ? 'avatar-group' : 'avatar-direct'}`}
            aria-hidden="true"
          >
            {isGroup ? '#' : getInitials(title)}
          </span>
          <div className="chat-header-info">
            <h1 className="chat-header-title">{title}</h1>
            <p className="chat-header-participants" title={participantNames.join(', ')}>
              {isGroup
                ? participantNames.join(', ')
                : `Conversa privada · ${participantNames.join(', ')}`}
            </p>
          </div>
        </div>

        <div className="chat-header-right">
          <button
            type="button"
            className={`btn-ghost btn-contrast ${highContrast ? 'is-active' : ''}`}
            aria-pressed={highContrast}
            onClick={onToggleHighContrast}
            title="Alternar modo alto contraste"
            aria-label="Alternar modo alto contraste"
          >
            <span aria-hidden="true">◐</span>
          </button>

          <span
            className={`chat-status-pill ${statusInfo.className}`}
            role="status"
            aria-live="polite"
            title={statusInfo.label}
          >
            <span aria-hidden="true">{statusInfo.symbol}</span>
            <span className="chat-status-pill-label">{statusInfo.label}</span>
          </span>

          {isGroup && (
            <>
              <button
                type="button"
                className="btn-secondary btn-add-member"
                onClick={onOpenAddMember}
              >
                + Adicionar Membro
              </button>
              <button
                type="button"
                className="btn-danger btn-leave-group"
                onClick={() => {
                  setLeaveError(null);
                  setConfirmLeaveOpen(true);
                }}
              >
                Sair do Grupo
              </button>
            </>
          )}
        </div>
      </header>

      {!isConnected && (
        <div className="chat-connection-banner" role="status" aria-live="polite">
          <span>
            {connectionStatus === 'reconnecting'
              ? 'Conexão perdida com a réplica atual. Reconectando em outra réplica...'
              : connectionStatus === 'connecting'
                ? 'Estabelecendo conexão WebSocket com o cluster de chat...'
                : 'WebSocket desconectado. O envio de mensagens está desabilitado.'}
          </span>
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
      )}

      <section
        className="messages-viewport"
        aria-label="Histórico de mensagens"
      >
        {isLoadingMessages && messages.length === 0 ? (
          <div className="messages-state">
            <p>Carregando histórico de mensagens...</p>
          </div>
        ) : messagesError && messages.length === 0 ? (
          <div className="messages-state messages-state-error" role="alert">
            <p>{messagesError}</p>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onRetryLoadMessages(conversation.id)}
            >
              Tentar novamente
            </button>
          </div>
        ) : messages.length === 0 ? (
          <div className="messages-state">
            <p>Nenhuma mensagem nesta conversa ainda.</p>
            <p className="messages-state-hint">
              Envie a primeira mensagem abaixo!
            </p>
          </div>
        ) : (
          <div
            className="messages-list"
            role="log"
            aria-live="polite"
            aria-relevant="additions"
          >
            {messages.map((message, index) => {
              const isSystem = message.senderId === 'system';
              const isOwn = message.senderId === session.userId;
              const currentDay = formatMessageDay(message.sentAt);
              const previousDay =
                index > 0 ? formatMessageDay(messages[index - 1].sentAt) : null;
              const showDayDivider = currentDay && currentDay !== previousDay;

              return (
                <div key={message.id} className="message-group-block">
                  {showDayDivider && (
                    <div className="day-divider" role="separator">
                      <span>{currentDay}</span>
                    </div>
                  )}
                  {isSystem ? (
                    <div className="system-message-row">
                      <span className="system-message-pill">
                        {message.content}{' '}
                        <time
                          className="system-message-time"
                          dateTime={message.sentAt}
                        >
                          {formatMessageTime(message.sentAt)}
                        </time>
                      </span>
                    </div>
                  ) : (
                    <article
                      className={`message-row ${isOwn ? 'is-own' : 'is-other'}`}
                    >
                      <div className="message-bubble">
                        {(!isOwn || isGroup) && (
                          <header className="message-meta">
                            <span className="message-sender">
                              {isOwn ? 'Você' : message.senderUsername}
                            </span>
                          </header>
                        )}
                        <div className="message-body-row">
                          <p className="message-content">{message.content}</p>
                          <time
                            className="message-time"
                            dateTime={message.sentAt}
                          >
                            {formatMessageTime(message.sentAt)}
                          </time>
                        </div>
                      </div>
                    </article>
                  )}
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>
        )}
      </section>

      <footer className="chat-composer-wrapper">
        {sendError && (
          <div className="composer-error" role="alert">
            {sendError}
          </div>
        )}
        <form className="chat-composer" onSubmit={handleFormSubmit}>
          <label htmlFor="message-input" className="visually-hidden">
            Mensagem
          </label>
          <input
            ref={inputRef}
            id="message-input"
            name="message"
            type="text"
            className="composer-input"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (sendError) setSendError(null);
            }}
            onKeyDown={handleKeyDown}
            disabled={!isConnected || isSending}
            placeholder={composerPlaceholder}
            autoComplete="off"
            enterKeyHint="send"
          />
          <button
            type="submit"
            className="btn-primary composer-send-btn"
            disabled={!isConnected || isSending || draft.trim().length === 0}
          >
            {isSending ? 'Enviando...' : 'Enviar'}
          </button>
        </form>
      </footer>

      <ModalDialog
        open={confirmLeaveOpen}
        title="Sair do Grupo"
        onClose={() => {
          if (!isLeaving) {
            setConfirmLeaveOpen(false);
            setLeaveError(null);
          }
        }}
      >
        <p className="modal-description">
          Tem certeza que deseja sair de <strong>{title}</strong>? Você deixará
          de receber novas mensagens e um aviso automático será exibido no chat.
        </p>

        {leaveError && (
          <div className="alert-error" role="alert">
            <span aria-hidden="true">!</span>
            <span>{leaveError}</span>
          </div>
        )}

        <div className="modal-actions">
          <button
            type="button"
            className="btn-secondary"
            autoFocus
            disabled={isLeaving}
            onClick={() => setConfirmLeaveOpen(false)}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="btn-danger"
            disabled={isLeaving}
            onClick={() => void handleConfirmLeave()}
          >
            {isLeaving ? 'Saindo...' : 'Confirmar saída'}
          </button>
        </div>
      </ModalDialog>
    </main>
  );
}
