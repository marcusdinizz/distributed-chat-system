import type { AuthSession, ChatMessage, Conversation, UserSummary } from '../types/chat';

export const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

interface ErrorPayload {
  message?: string;
  title?: string;
  errors?: Record<string, string[]>;
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as ErrorPayload;
    if (data.message) {
      return data.message;
    }
    if (data.errors) {
      const firstMessages = Object.values(data.errors).flat();
      if (firstMessages.length > 0) {
        return firstMessages.join(' ');
      }
    }
    if (data.title) {
      return data.title;
    }
  } catch {
    // Response body is not JSON
  }

  switch (response.status) {
    case 400:
      return 'Dados inválidos. Verifique os campos informados.';
    case 401:
      return 'Credenciais inválidas ou sessão expirada.';
    case 403:
      return 'Você não tem permissão para realizar esta ação.';
    case 404:
      return 'Recurso não encontrado.';
    case 409:
      return 'Este nome de usuário já está em uso.';
    default:
      return `Erro inesperado na comunicação com o servidor (${response.status}).`;
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      0,
      'Não foi possível conectar ao servidor. Verifique se o backend está em execução.',
    );
  }

  if (!response.ok) {
    const message = await parseErrorMessage(response);
    throw new ApiError(response.status, message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function registerUser(username: string, password: string): Promise<AuthSession> {
  return apiFetch<AuthSession>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function loginUser(username: string, password: string): Promise<AuthSession> {
  return apiFetch<AuthSession>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function getUsers(token: string): Promise<UserSummary[]> {
  return apiFetch<UserSummary[]>('/api/users', { method: 'GET' }, token);
}

export function getConversations(token: string): Promise<Conversation[]> {
  return apiFetch<Conversation[]>('/api/conversations', { method: 'GET' }, token);
}

export function createDirectConversation(
  token: string,
  targetUserId: string,
): Promise<Conversation> {
  return apiFetch<Conversation>(
    '/api/conversations/direct',
    {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    },
    token,
  );
}

export function createGroupConversation(
  token: string,
  name: string,
  participantIds: string[],
): Promise<Conversation> {
  return apiFetch<Conversation>(
    '/api/conversations/group',
    {
      method: 'POST',
      body: JSON.stringify({ name, participantIds }),
    },
    token,
  );
}

export function addGroupMember(
  token: string,
  conversationId: string,
  userId: string,
): Promise<void> {
  return apiFetch<void>(
    `/api/conversations/${encodeURIComponent(conversationId)}/members`,
    {
      method: 'POST',
      body: JSON.stringify({ userId }),
    },
    token,
  );
}

export function leaveGroup(
  token: string,
  conversationId: string,
): Promise<void> {
  return apiFetch<void>(
    `/api/conversations/${encodeURIComponent(conversationId)}/members/me`,
    {
      method: 'DELETE',
    },
    token,
  );
}

export function getConversationMessages(
  token: string,
  conversationId: string,
  limit = 100,
): Promise<ChatMessage[]> {
  return apiFetch<ChatMessage[]>(
    `/api/conversations/${encodeURIComponent(conversationId)}/messages?limit=${limit}`,
    { method: 'GET' },
    token,
  );
}
