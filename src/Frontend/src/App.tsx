import { HubConnection, HubConnectionState } from '@microsoft/signalr';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import { AddMemberModal } from './components/AddMemberModal';
import { AuthScreen } from './components/AuthScreen';
import { BroadcastModal } from './components/BroadcastModal';
import { ChatArea } from './components/ChatArea';
import { CreateGroupModal } from './components/CreateGroupModal';
import { NewDirectModal } from './components/NewDirectModal';
import { Sidebar } from './components/Sidebar';
import {
  addGroupMember,
  ApiError,
  createDirectConversation,
  createGroupConversation,
  getConversationMessages,
  getConversations,
  getUsers,
  leaveGroup,
} from './services/api';
import {
  createChatConnection,
  HUB_EVENTS,
  HUB_METHODS,
} from './services/signalr';
import type {
  AuthSession,
  ChatMessage,
  ConnectionStatus,
  Conversation,
  UserSummary,
} from './types/chat';
import {
  buildUserMap,
  getConversationActivityTimestamp,
  mergeMessagesUnique,
} from './utils/chatHelpers';

const SESSION_STORAGE_KEY = 'distributed_chat_session';
const HIGH_CONTRAST_STORAGE_KEY = 'distributed_chat_high_contrast';
const AUTO_SYNC_INTERVAL_MS = 4000;

function loadHighContrastPreference(): boolean {
  try {
    const stored = localStorage.getItem(HIGH_CONTRAST_STORAGE_KEY);
    if (stored === 'true') return true;
    if (stored === 'false') return false;
  } catch {
    // Ignore storage errors
  }
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-contrast: more)').matches
  );
}

function loadStoredSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (parsed.userId && parsed.username && parsed.token) {
      return {
        userId: parsed.userId,
        username: parsed.username,
        token: parsed.token,
      };
    }
  } catch {
    // Ignore invalid storage contents
  }
  return null;
}

function saveStoredSession(session: AuthSession | null) {
  try {
    if (session) {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

type ActiveModal = 'direct' | 'group' | 'addMember' | 'broadcast' | null;

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(loadStoredSession);
  const [highContrast, setHighContrast] = useState<boolean>(
    loadHighContrastPreference,
  );
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [messagesByConversation, setMessagesByConversation] = useState<
    Record<string, ChatMessage[]>
  >({});
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(
    () => (loadStoredSession() ? 'connecting' : 'disconnected'),
  );
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);

  const connectionRef = useRef<HubConnection | null>(null);
  const selectedConversationIdRef = useRef<string | null>(null);
  const knownConversationIdsRef = useRef<Set<string>>(new Set());
  const hasLoadedInitialRef = useRef(false);
  const isSyncingRef = useRef(false);

  useEffect(() => {
    selectedConversationIdRef.current = selectedConversationId;
  }, [selectedConversationId]);

  const userMap = useMemo(() => buildUserMap(users), [users]);

  const sortedConversations = useMemo(() => {
    return [...conversations].sort((a, b) => {
      const timeB = getConversationActivityTimestamp(b, messagesByConversation[b.id]);
      const timeA = getConversationActivityTimestamp(a, messagesByConversation[a.id]);
      return timeB - timeA;
    });
  }, [conversations, messagesByConversation]);

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.id === selectedConversationId) ?? null,
    [conversations, selectedConversationId],
  );

  const activeMessages = useMemo(
    () =>
      selectedConversationId
        ? (messagesByConversation[selectedConversationId] ?? [])
        : [],
    [messagesByConversation, selectedConversationId],
  );

  useEffect(() => {
    document.documentElement.dataset.contrast = highContrast ? 'high' : 'normal';
    try {
      localStorage.setItem(HIGH_CONTRAST_STORAGE_KEY, String(highContrast));
    } catch {
      // Ignore storage errors
    }
  }, [highContrast]);

  const handleToggleHighContrast = useCallback(() => {
    setHighContrast((prev) => !prev);
  }, []);

  useEffect(() => {
    document.title = session
      ? `${session.username} | DistributedChat`
      : 'Entrar | DistributedChat';
  }, [session]);

  const handleLogout = useCallback(() => {
    saveStoredSession(null);
    knownConversationIdsRef.current.clear();
    hasLoadedInitialRef.current = false;
    setSession(null);
    setUsers([]);
    setConversations([]);
    setSelectedConversationId(null);
    setMessagesByConversation({});
    setUnreadCounts({});
    setConnectionStatus('disconnected');
    setActiveModal(null);
  }, []);

  const handleAuthenticated = useCallback((nextSession: AuthSession) => {
    saveStoredSession(nextSession);
    knownConversationIdsRef.current.clear();
    hasLoadedInitialRef.current = false;
    setSession(nextSession);
    setConnectionStatus('connecting');
  }, []);

  const joinConversationOnHub = useCallback(async (conversationId: string) => {
    const conn = connectionRef.current;
    if (!conn || conn.state !== HubConnectionState.Connected) return;
    try {
      await conn.invoke(HUB_METHODS.JOIN_CONVERSATION, conversationId);
    } catch (err) {
      console.warn('Falha ao entrar na sala SignalR:', err);
    }
  }, []);

  const loadMessagesForConversation = useCallback(
    async (token: string, conversationId: string) => {
      setIsLoadingMessages(true);
      setMessagesError(null);
      try {
        const history = await getConversationMessages(token, conversationId, 100);
        setMessagesByConversation((prev) => ({
          ...prev,
          [conversationId]: mergeMessagesUnique(
            prev[conversationId] ?? [],
            history,
          ),
        }));
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleLogout();
          return;
        }
        setMessagesError(
          err instanceof Error
            ? err.message
            : 'Erro ao carregar histórico de mensagens.',
        );
      } finally {
        setIsLoadingMessages(false);
      }
    },
    [handleLogout],
  );

  // Silent sync for users & conversations: auto-joins new SignalR groups and fetches previews
  const syncDirectoryAndConversations = useCallback(
    async (token: string, userId: string, joinAllOnHub = false) => {
      if (isSyncingRef.current) return;
      isSyncingRef.current = true;

      try {
        const [fetchedUsers, fetchedConversations] = await Promise.all([
          getUsers(token),
          getConversations(token),
        ]);

        setUsers(fetchedUsers);
        setConversations(fetchedConversations);

        const isInitialSync = !hasLoadedInitialRef.current;
        const previousKnown = knownConversationIdsRef.current;
        const newlyDiscovered = fetchedConversations.filter(
          (c) => !previousKnown.has(c.id),
        );

        for (const conv of fetchedConversations) {
          previousKnown.add(conv.id);
        }
        hasLoadedInitialRef.current = true;

        const conn = connectionRef.current;
        const toJoin = joinAllOnHub ? fetchedConversations : newlyDiscovered;
        if (conn && conn.state === HubConnectionState.Connected && toJoin.length > 0) {
          await Promise.allSettled(
            toJoin.map((c) => conn.invoke(HUB_METHODS.JOIN_CONVERSATION, c.id)),
          );
        }

        // Fetch latest messages for newly discovered conversations (or previews on initial load)
        const conversationsToPreview = isInitialSync
          ? fetchedConversations
          : newlyDiscovered;

        if (conversationsToPreview.length > 0) {
          const limit = isInitialSync ? 1 : 20;
          const results = await Promise.allSettled(
            conversationsToPreview.map(async (conv) => ({
              convId: conv.id,
              msgs: await getConversationMessages(token, conv.id, limit),
            })),
          );

          const updates: Array<{ convId: string; msgs: ChatMessage[] }> = [];
          for (const res of results) {
            if (res.status === 'fulfilled' && res.value.msgs.length > 0) {
              updates.push(res.value);
            }
          }

          if (updates.length > 0) {
            setMessagesByConversation((prev) => {
              const next = { ...prev };
              for (const { convId, msgs } of updates) {
                next[convId] = mergeMessagesUnique(next[convId] ?? [], msgs);
              }
              return next;
            });

            if (!isInitialSync) {
              setUnreadCounts((prev) => {
                const next = { ...prev };
                for (const { convId, msgs } of updates) {
                  if (convId === selectedConversationIdRef.current) continue;
                  const unreadFromOthers = msgs.filter(
                    (m) => m.senderId !== userId && m.senderId !== 'system',
                  ).length;
                  if (unreadFromOthers > 0) {
                    next[convId] = (next[convId] ?? 0) + unreadFromOthers;
                  }
                }
                return next;
              });
            }
          }
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleLogout();
        } else {
          console.error('Erro na sincronização automática:', err);
        }
      } finally {
        isSyncingRef.current = false;
      }
    },
    [handleLogout],
  );

  // Automatic initial load + silent background polling + sync on tab focus
  useEffect(() => {
    if (!session) return;

    const { token, userId } = session;
    const initialTimerId = window.setTimeout(() => {
      void syncDirectoryAndConversations(token, userId, false);
    }, 0);

    const intervalId = window.setInterval(() => {
      if (!document.hidden) {
        void syncDirectoryAndConversations(token, userId, false);
      }
    }, AUTO_SYNC_INTERVAL_MS);

    const handleVisibilityOrFocus = () => {
      if (!document.hidden) {
        void syncDirectoryAndConversations(token, userId, false);
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearTimeout(initialTimerId);
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [session, syncDirectoryAndConversations]);

  // SignalR WebSocket lifecycle with automatic failover reconnection
  useEffect(() => {
    if (!session) return;

    let cancelled = false;
    const { token, userId } = session;
    const connection = createChatConnection(token);
    connectionRef.current = connection;

    connection.on(HUB_EVENTS.RECEIVE_MESSAGE, (incoming: ChatMessage) => {
      if (cancelled || !incoming?.id || !incoming?.conversationId) return;

      setMessagesByConversation((prev) => ({
        ...prev,
        [incoming.conversationId]: mergeMessagesUnique(
          prev[incoming.conversationId] ?? [],
          [incoming],
        ),
      }));

      const isActive =
        selectedConversationIdRef.current === incoming.conversationId;
      if (!isActive && incoming.senderId !== userId && incoming.senderId !== 'system') {
        setUnreadCounts((prev) => ({
          ...prev,
          [incoming.conversationId]: (prev[incoming.conversationId] ?? 0) + 1,
        }));
      }

      if (!knownConversationIdsRef.current.has(incoming.conversationId)) {
        void syncDirectoryAndConversations(token, userId, false);
      }
    });

    connection.onreconnecting(() => {
      if (!cancelled) {
        setConnectionStatus('reconnecting');
      }
    });

    connection.onreconnected(() => {
      if (cancelled) return;
      setConnectionStatus('connected');

      // Sync conversations and active message history after failover to another replica
      void syncDirectoryAndConversations(token, userId, true);
      const currentConvId = selectedConversationIdRef.current;
      if (currentConvId) {
        void loadMessagesForConversation(token, currentConvId);
      }
    });

    connection.onclose(() => {
      if (!cancelled) {
        setConnectionStatus('disconnected');
      }
    });

    const startPromise = connection
      .start()
      .then(async () => {
        if (cancelled) return;
        setConnectionStatus('connected');
        const currentConvId = selectedConversationIdRef.current;
        if (currentConvId) {
          await connection
            .invoke(HUB_METHODS.JOIN_CONVERSATION, currentConvId)
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Falha ao conectar ao SignalR Hub:', err);
          setConnectionStatus('disconnected');
        }
      });

    return () => {
      cancelled = true;
      connection.off(HUB_EVENTS.RECEIVE_MESSAGE);
      if (connectionRef.current === connection) {
        connectionRef.current = null;
      }
      void startPromise.finally(() => {
        void connection.stop().catch(() => {});
      });
    };
  }, [
    session,
    reconnectAttempt,
    syncDirectoryAndConversations,
    loadMessagesForConversation,
  ]);

  const handleSelectConversation = useCallback(
    (conversationId: string) => {
      if (!session) return;
      setSelectedConversationId(conversationId);
      setUnreadCounts((prev) => {
        if (!prev[conversationId]) return prev;
        const next = { ...prev };
        delete next[conversationId];
        return next;
      });
      void joinConversationOnHub(conversationId);
      void loadMessagesForConversation(session.token, conversationId);
    },
    [session, joinConversationOnHub, loadMessagesForConversation],
  );

  const upsertAndSelectConversation = useCallback(
    async (conversation: Conversation) => {
      if (!session) return;
      knownConversationIdsRef.current.add(conversation.id);
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === conversation.id);
        if (exists) {
          return prev.map((c) => (c.id === conversation.id ? conversation : c));
        }
        return [conversation, ...prev];
      });
      setSelectedConversationId(conversation.id);
      await joinConversationOnHub(conversation.id);
      await loadMessagesForConversation(session.token, conversation.id);
    },
    [session, joinConversationOnHub, loadMessagesForConversation],
  );

  const handleStartDirect = useCallback(
    async (targetUserId: string) => {
      if (!session) return;
      const conversation = await createDirectConversation(
        session.token,
        targetUserId,
      );
      await upsertAndSelectConversation(conversation);
    },
    [session, upsertAndSelectConversation],
  );

  const handleCreateGroup = useCallback(
    async (name: string, participantIds: string[]) => {
      if (!session) return;
      const conversation = await createGroupConversation(
        session.token,
        name,
        participantIds,
      );
      await upsertAndSelectConversation(conversation);
    },
    [session, upsertAndSelectConversation],
  );

  const handleAddMember = useCallback(
    async (conversationId: string, userId: string) => {
      if (!session) return;
      await addGroupMember(session.token, conversationId, userId);
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== conversationId) return c;
          if (c.participants.includes(userId)) return c;
          return { ...c, participants: [...c.participants, userId] };
        }),
      );
    },
    [session],
  );

  const handleLeaveGroup = useCallback(
    async (conversationId: string) => {
      if (!session) return;
      const conn = connectionRef.current;
      if (conn && conn.state === HubConnectionState.Connected) {
        await conn
          .invoke(HUB_METHODS.LEAVE_CONVERSATION, conversationId)
          .catch(() => {});
      }

      try {
        await leaveGroup(session.token, conversationId);
      } catch (err) {
        // Re-join SignalR group if REST call failed so user stays subscribed
        await joinConversationOnHub(conversationId);
        throw err;
      }

      knownConversationIdsRef.current.delete(conversationId);
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      setUnreadCounts((prev) => {
        if (!prev[conversationId]) return prev;
        const next = { ...prev };
        delete next[conversationId];
        return next;
      });
      setSelectedConversationId((prev) =>
        prev === conversationId ? null : prev,
      );
    },
    [session, joinConversationOnHub],
  );

  const handleSendMessage = useCallback(
    async (conversationId: string, content: string) => {
      const conn = connectionRef.current;
      if (!conn || conn.state !== HubConnectionState.Connected) {
        throw new Error(
          'WebSocket não está conectado. Aguarde a reconexão para enviar.',
        );
      }
      await conn.invoke(HUB_METHODS.SEND_MESSAGE, conversationId, content);
    },
    [],
  );

  const handleSendBroadcast = useCallback(
    async (targetUserIds: string[], content: string) => {
      if (!session) return;
      const conn = connectionRef.current;
      if (!conn || conn.state !== HubConnectionState.Connected) {
        throw new Error(
          'WebSocket não está conectado. Aguarde a reconexão para enviar.',
        );
      }
      await conn.invoke(HUB_METHODS.SEND_BROADCAST, targetUserIds, content);
      await syncDirectoryAndConversations(session.token, session.userId, true);
    },
    [session, syncDirectoryAndConversations],
  );

  const handleReconnect = useCallback(() => {
    setConnectionStatus('connecting');
    setReconnectAttempt((prev) => prev + 1);
  }, []);

  if (!session) {
    return (
      <AuthScreen
        onAuthenticated={handleAuthenticated}
        highContrast={highContrast}
        onToggleHighContrast={handleToggleHighContrast}
      />
    );
  }

  return (
    <div className="app-shell">
      {!selectedConversation ? (
        <Sidebar
          session={session}
          conversations={sortedConversations}
          selectedConversationId={selectedConversationId}
          messagesByConversation={messagesByConversation}
          userMap={userMap}
          unreadCounts={unreadCounts}
          connectionStatus={connectionStatus}
          onSelectConversation={handleSelectConversation}
          onOpenNewDirect={() => {
            void syncDirectoryAndConversations(session.token, session.userId, false);
            setActiveModal('direct');
          }}
          onOpenCreateGroup={() => {
            void syncDirectoryAndConversations(session.token, session.userId, false);
            setActiveModal('group');
          }}
          onOpenBroadcast={() => {
            void syncDirectoryAndConversations(session.token, session.userId, false);
            setActiveModal('broadcast');
          }}
          highContrast={highContrast}
          onToggleHighContrast={handleToggleHighContrast}
          onReconnect={handleReconnect}
          onLogout={handleLogout}
        />
      ) : (
        <ChatArea
          key={selectedConversation.id}
          session={session}
          conversation={selectedConversation}
          messages={activeMessages}
          userMap={userMap}
          connectionStatus={connectionStatus}
          isLoadingMessages={isLoadingMessages}
          messagesError={messagesError}
          onSendMessage={handleSendMessage}
          onRetryLoadMessages={(convId) =>
            void loadMessagesForConversation(session.token, convId)
          }
          onOpenAddMember={() => {
            void syncDirectoryAndConversations(session.token, session.userId, false);
            setActiveModal('addMember');
          }}
          onLeaveGroup={handleLeaveGroup}
          highContrast={highContrast}
          onToggleHighContrast={handleToggleHighContrast}
          onBackToList={() => setSelectedConversationId(null)}
          onReconnect={handleReconnect}
        />
      )}

      <NewDirectModal
        open={activeModal === 'direct'}
        users={users}
        currentUserId={session.userId}
        onClose={() => setActiveModal(null)}
        onStartDirect={handleStartDirect}
      />

      <CreateGroupModal
        open={activeModal === 'group'}
        users={users}
        currentUserId={session.userId}
        onClose={() => setActiveModal(null)}
        onCreateGroup={handleCreateGroup}
      />

      <AddMemberModal
        open={activeModal === 'addMember'}
        conversation={selectedConversation}
        users={users}
        onClose={() => setActiveModal(null)}
        onAddMember={handleAddMember}
      />

      <BroadcastModal
        open={activeModal === 'broadcast'}
        users={users}
        currentUserId={session.userId}
        isConnected={connectionStatus === 'connected'}
        onClose={() => setActiveModal(null)}
        onSendBroadcast={handleSendBroadcast}
      />
    </div>
  );
}
