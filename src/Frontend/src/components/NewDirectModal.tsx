import { useState } from 'react';
import type { UserSummary } from '../types/chat';
import { getInitials } from '../utils/chatHelpers';
import { ModalDialog } from './ModalDialog';

interface NewDirectModalProps {
  open: boolean;
  users: UserSummary[];
  currentUserId: string;
  onClose: () => void;
  onStartDirect: (targetUserId: string) => Promise<void>;
}

export function NewDirectModal({
  open,
  users,
  currentUserId,
  onClose,
  onStartDirect,
}: NewDirectModalProps) {
  const [query, setQuery] = useState('');
  const [loadingUserId, setLoadingUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const normalizedQuery = query.trim().toLowerCase();
  const candidates = users.filter(
    (u) =>
      u.id !== currentUserId &&
      (!normalizedQuery || u.username.toLowerCase().includes(normalizedQuery)),
  );

  function handleClose() {
    setQuery('');
    setError(null);
    setLoadingUserId(null);
    onClose();
  }

  async function handleSelectUser(userId: string) {
    setLoadingUserId(userId);
    setError(null);
    try {
      await onStartDirect(userId);
      handleClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao iniciar conversa.',
      );
      setLoadingUserId(null);
    }
  }

  return (
    <ModalDialog open={open} title="Nova Conversa" onClose={handleClose}>
      <p className="modal-description">
        Escolha um usuário cadastrado para iniciar ou retomar uma conversa.
      </p>

      {error && (
        <div className="alert-error" role="alert">
          <span aria-hidden="true">!</span>
          <span>{error}</span>
        </div>
      )}

      <search className="modal-search">
        <label htmlFor="direct-user-search" className="visually-hidden">
          Filtrar usuários
        </label>
        <input
          id="direct-user-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar usuário..."
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
        />
      </search>

      {candidates.length === 0 ? (
        <p className="modal-empty">
          {users.length <= 1
            ? 'Nenhum outro usuário cadastrado ainda.'
            : 'Nenhum usuário encontrado com este filtro.'}
        </p>
      ) : (
        <ul className="modal-user-list" role="list">
          {candidates.map((user) => (
            <li key={user.id}>
              <button
                type="button"
                className="modal-user-item"
                disabled={loadingUserId !== null}
                onClick={() => void handleSelectUser(user.id)}
              >
                <span className="avatar avatar-direct" aria-hidden="true">
                  {getInitials(user.username)}
                </span>
                <span className="modal-user-name">{user.username}</span>
                <span className="modal-user-action">
                  {loadingUserId === user.id ? 'Abrindo...' : 'Conversar'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </ModalDialog>
  );
}
