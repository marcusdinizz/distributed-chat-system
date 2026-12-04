import { useRef, useState, type FormEvent } from 'react';
import { ApiError, loginUser, registerUser } from '../services/api';
import type { AuthSession } from '../types/chat';

interface AuthScreenProps {
  onAuthenticated: (session: AuthSession) => void;
  highContrast: boolean;
  onToggleHighContrast: () => void;
}

type AuthMode = 'login' | 'register';

export function AuthScreen({
  onAuthenticated,
  highContrast,
  onToggleHighContrast,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);

  const isRegister = mode === 'register';

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setConfirmPassword('');
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedUsername = username.trim();
    if (trimmedUsername.length < 3) {
      setError('O nome de usuário deve ter pelo menos 3 caracteres.');
      usernameRef.current?.focus();
      return;
    }
    if (password.length < 4) {
      setError('A senha deve ter pelo menos 4 caracteres.');
      passwordRef.current?.focus();
      return;
    }
    if (isRegister && password !== confirmPassword) {
      setError('As senhas não coincidem. Digite a mesma senha nos dois campos.');
      confirmPasswordRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const session = isRegister
        ? await registerUser(trimmedUsername, password)
        : await loginUser(trimmedUsername, password);
      onAuthenticated(session);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setError(err.message || 'Credenciais inválidas. Verifique usuário e senha.');
        } else if (err.status === 409) {
          setError(err.message || 'Username já está em uso. Escolha outro nome.');
        } else {
          setError(err.message);
        }
      } else {
        setError('Erro inesperado ao autenticar. Tente novamente.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="auth-top-actions">
          <button
            type="button"
            className={`btn-ghost btn-contrast ${highContrast ? 'is-active' : ''}`}
            aria-pressed={highContrast}
            onClick={onToggleHighContrast}
          >
            <span aria-hidden="true">◐</span> Alto Contraste
          </button>
        </div>
        <header className="auth-header">
          <div className="auth-brand" aria-hidden="true">
            DC
          </div>
          <h1 className="auth-title">DistributedChat</h1>
          <p className="auth-subtitle">
            Mensageria em tempo real com balanceamento e failover transparente
          </p>
        </header>

        <div className="auth-tabs" role="tablist" aria-label="Modo de autenticação">
          <button
            type="button"
            role="tab"
            id="tab-login"
            aria-selected={!isRegister}
            aria-controls="auth-form-panel"
            className={`auth-tab ${!isRegister ? 'is-active' : ''}`}
            onClick={() => switchMode('login')}
          >
            Entrar
          </button>
          <button
            type="button"
            role="tab"
            id="tab-register"
            aria-selected={isRegister}
            aria-controls="auth-form-panel"
            className={`auth-tab ${isRegister ? 'is-active' : ''}`}
            onClick={() => switchMode('register')}
          >
            Criar Conta
          </button>
        </div>

        <form
          id="auth-form-panel"
          className="auth-form"
          aria-labelledby={isRegister ? 'tab-register' : 'tab-login'}
          onSubmit={handleSubmit}
          method="post"
          noValidate
        >
          {error && (
            <div className="alert-error" role="alert">
              <span aria-hidden="true">!</span>
              <span>{error}</span>
            </div>
          )}

          <div className="form-field">
            <label htmlFor="auth-username">
              Nome de usuário <span aria-hidden="true">*</span>
            </label>
            <span id="username-hint" className="field-hint">
              Entre 3 e 50 caracteres (ex.: alice)
            </span>
            <input
              ref={usernameRef}
              id="auth-username"
              name="username"
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (error) setError(null);
              }}
              required
              minLength={3}
              maxLength={50}
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              aria-describedby="username-hint"
              aria-invalid={error ? 'true' : 'false'}
              placeholder="Digite seu usuário"
            />
          </div>

          <div className="form-field">
            <div className="label-row">
              <label htmlFor="auth-password">
                Senha <span aria-hidden="true">*</span>
              </label>
              <button
                type="button"
                className="text-toggle-btn"
                aria-pressed={showPassword}
                aria-controls={
                  isRegister ? 'auth-password auth-confirm-password' : 'auth-password'
                }
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              </button>
            </div>
            <span id="password-hint" className="field-hint">
              Mínimo de 4 caracteres
            </span>
            <input
              ref={passwordRef}
              id="auth-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              required
              minLength={4}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              enterKeyHint={isRegister ? 'next' : 'done'}
              aria-describedby="password-hint"
              aria-invalid={error ? 'true' : 'false'}
              placeholder="Digite sua senha"
            />
          </div>

          {isRegister && (
            <div className="form-field">
              <label htmlFor="auth-confirm-password">
                Confirmar senha <span aria-hidden="true">*</span>
              </label>
              <span id="confirm-password-hint" className="field-hint">
                Repita a senha informada acima
              </span>
              <input
                ref={confirmPasswordRef}
                id="auth-confirm-password"
                name="confirmPassword"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError(null);
                }}
                required
                minLength={4}
                autoComplete="new-password"
                enterKeyHint="done"
                aria-describedby="confirm-password-hint"
                aria-invalid={
                  error && confirmPassword !== password ? 'true' : 'false'
                }
                placeholder="Confirme sua senha"
              />
            </div>
          )}

          <button
            type="submit"
            className="btn-primary btn-full"
            disabled={submitting}
          >
            {submitting
              ? isRegister
                ? 'Criando conta...'
                : 'Entrando...'
              : isRegister
                ? 'Criar conta e entrar'
                : 'Entrar no chat'}
          </button>
        </form>
      </div>
    </main>
  );
}
