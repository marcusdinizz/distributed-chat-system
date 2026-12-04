import { useRef, useState, type FormEvent } from 'react';
import type { UserSummary } from '../types/chat';
import { ModalDialog } from './ModalDialog';

interface BroadcastModalProps {
  open: boolean;
  users: UserSummary[];
  currentUserId: string;
  isConnected: boolean;
  onClose: () => void;
  onSendBroadcast: (targetUserIds: string[], content: string) => Promise<void>;
}

export function BroadcastModal({
  open,
  users,
  currentUserId,
  isConnected,
  onClose,
  onSendBroadcast,
}: BroadcastModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const candidates = users.filter((u) => u.id !== currentUserId);
  const allSelected =
    candidates.length > 0 && selectedIds.length === candidates.length;

  function handleClose() {
    setSelectedIds([]);
    setContent('');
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
    if (error) setError(null);
  }

  function handleToggleAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(candidates.map((u) => u.id));
    }
    if (error) setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (selectedIds.length === 0) {
      setError('Selecione pelo menos um destinatário para enviar o broadcast.');
      return;
    }

    const trimmed = content.trim();
    if (!trimmed) {
      setError('Digite uma mensagem antes de enviar o broadcast.');
      textareaRef.current?.focus();
      return;
    }

    if (!isConnected) {
      setError('WebSocket desconectado. Aguarde a conexão para enviar.');
      return;
    }

    setSubmitting(true);
    try {
      await onSendBroadcast(selectedIds, trimmed);
      handleClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível enviar o broadcast.',
      );
      setSubmitting(false);
    }
  }

  return (
    <ModalDialog open={open} title="Nova Transmissão" onClose={handleClose}>
      <p className="modal-description">
        Envie uma mesma mensagem para vários contatos de uma vez. Cada pessoa
        receberá individualmente na conversa privada com você.
      </p>

      <form className="modal-form" onSubmit={handleSubmit} noValidate>
        {error && (
          <div className="alert-error" role="alert">
            <span aria-hidden="true">!</span>
            <span>{error}</span>
          </div>
        )}

        <fieldset className="checkbox-fieldset">
          <legend>Destinatários ({selectedIds.length} selecionados)</legend>
          {candidates.length === 0 ? (
            <p className="modal-empty">
              Nenhum outro usuário cadastrado ainda.
            </p>
          ) : (
            <>
              <div className="fieldset-actions">
                <button
                  type="button"
                  className="text-toggle-btn"
                  onClick={handleToggleAll}
                >
                  {allSelected ? 'Limpar seleção' : 'Selecionar todos'}
                </button>
              </div>
              <div className="checkbox-list">
                {candidates.map((user) => {
                  const checkboxId = `broadcast-target-${user.id}`;
                  const checked = selectedIds.includes(user.id);
                  return (
                    <div key={user.id} className="checkbox-row">
                      <input
                        id={checkboxId}
                        type="checkbox"
                        name="broadcastTargets"
                        value={user.id}
                        checked={checked}
                        onChange={() => toggleUser(user.id)}
                      />
                      <label htmlFor={checkboxId}>{user.username}</label>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </fieldset>

        <div className="form-field">
          <label htmlFor="broadcast-content">
            Mensagem <span aria-hidden="true">*</span>
          </label>
          <span id="broadcast-hint" className="field-hint">
            Será enviada como mensagem comum na conversa privada de cada contato selecionado
          </span>
          <textarea
            ref={textareaRef}
            id="broadcast-content"
            name="broadcastContent"
            rows={3}
            maxLength={500}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              if (error) setError(null);
            }}
            required
            aria-describedby="broadcast-hint"
            placeholder="Digite sua mensagem..."
          />
        </div>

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
            disabled={submitting || !isConnected || candidates.length === 0}
          >
            {submitting ? 'Enviando...' : 'Enviar Mensagem'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
