import { useState } from 'react';
import type { Conversation, UserSummary } from '../types/chat';
import { getInitials } from '../utils/chatHelpers';
import { ModalDialog } from './ModalDialog';

interface AddMemberModalProps {
  open: boolean;
  conversation: Conversation | null;
  users: UserSummary[];
  onClose: () => void;
  onAddMember: (conversationId: string, userId: string) => Promise<void>;
}

export function AddMemberModal({
  open,
  conversation,
  users,
  onClose,
  onAddMember,
}: AddMemberModalProps) {
  const [loadingUserId, setLoadingUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const existingIds = new Set(conversation?.participants ?? []);
  const availableUsers = users.filter((u) => !existingIds.has(u.id));

  function handleClose() {
    setError(null);
    setLoadingUserId(null);
    onClose();
  }

  async function handleAdd(userId: string) {
    if (!conversation) return;
    setLoadingUserId(userId);
    setError(null);
    try {
      await onAddMember(conversation.id, userId);
      handleClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível adicionar o membro ao grupo.',
      );
      setLoadingUserId(null);
    }
  }

  return (
    <ModalDialog
      open={open}
      title={`Adicionar membro — ${conversation?.name ?? 'Grupo'}`}
      onClose={handleClose}
    >
      <p className="modal-description">
        Selecione um usuário que ainda não faz parte deste grupo.
      </p>

      {error && (
        <div className="alert-error" role="alert">
          <span aria-hidden="true">!</span>
          <span>{error}</span>
        </div>
      )}

      {availableUsers.length === 0 ? (
        <p className="modal-empty">
          Todos os usuários cadastrados já participam deste grupo.
        </p>
      ) : (
        <ul className="modal-user-list" role="list">
          {availableUsers.map((user) => (
            <li key={user.id}>
              <button
                type="button"
                className="modal-user-item"
                disabled={loadingUserId !== null}
                onClick={() => void handleAdd(user.id)}
              >
                <span className="avatar avatar-direct" aria-hidden="true">
                  {getInitials(user.username)}
                </span>
                <span className="modal-user-name">{user.username}</span>
                <span className="modal-user-action">
                  {loadingUserId === user.id ? 'Adicionando...' : '+ Adicionar'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </ModalDialog>
  );
}
