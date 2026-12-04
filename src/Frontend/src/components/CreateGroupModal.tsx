import { useState, type FormEvent } from 'react';
import type { UserSummary } from '../types/chat';
import { ModalDialog } from './ModalDialog';

interface CreateGroupModalProps {
  open: boolean;
  users: UserSummary[];
  currentUserId: string;
  onClose: () => void;
  onCreateGroup: (name: string, participantIds: string[]) => Promise<void>;
}

export function CreateGroupModal({
  open,
  users,
  currentUserId,
  onClose,
  onCreateGroup,
}: CreateGroupModalProps) {
  const [name, setName] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const candidates = users.filter((u) => u.id !== currentUserId);

  function handleClose() {
    setName('');
    setSelectedIds([]);
    setError(null);
    setSubmitting(false);
    onClose();
  }

  function toggleUser(userId: string) {
    setSelectedIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError('O nome do grupo deve ter pelo menos 2 caracteres.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreateGroup(trimmedName, selectedIds);
      handleClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível criar o grupo.',
      );
      setSubmitting(false);
    }
  }

  return (
    <ModalDialog open={open} title="Novo Grupo" onClose={handleClose}>
      <form className="modal-form" onSubmit={handleSubmit} noValidate>
        {error && (
          <div className="alert-error" role="alert">
            <span aria-hidden="true">!</span>
            <span>{error}</span>
          </div>
        )}

        <div className="form-field">
          <label htmlFor="group-name">
            Nome do grupo <span aria-hidden="true">*</span>
          </label>
          <span id="group-name-hint" className="field-hint">
            Entre 2 e 80 caracteres
          </span>
          <input
            id="group-name"
            name="groupName"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(null);
            }}
            required
            minLength={2}
            maxLength={80}
            aria-describedby="group-name-hint"
            placeholder="Ex.: Equipe Sistemas Distribuídos"
          />
        </div>

        <fieldset className="checkbox-fieldset">
          <legend>Participantes ({selectedIds.length} selecionados)</legend>
          {candidates.length === 0 ? (
            <p className="modal-empty">
              Nenhum outro usuário cadastrado ainda. Você pode criar o grupo e
              adicionar membros depois.
            </p>
          ) : (
            <div className="checkbox-list">
              {candidates.map((user) => {
                const checkboxId = `group-member-${user.id}`;
                const checked = selectedIds.includes(user.id);
                return (
                  <div key={user.id} className="checkbox-row">
                    <input
                      id={checkboxId}
                      type="checkbox"
                      name="participants"
                      value={user.id}
                      checked={checked}
                      onChange={() => toggleUser(user.id)}
                    />
                    <label htmlFor={checkboxId}>{user.username}</label>
                  </div>
                );
              })}
            </div>
          )}
        </fieldset>

        <div className="modal-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={handleClose}
            disabled={submitting}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={submitting}
          >
            {submitting ? 'Criando...' : 'Criar Grupo'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
