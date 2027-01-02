import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { errorMessage } from '../api.js';
import AuthLayout from '../components/AuthLayout.jsx';
import Icon from '../components/Icon.jsx';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await login(email, password);
      // admins land on the dashboard; everyone else on their documents
      navigate(data?.user?.isAdmin ? '/admin' : '/documents');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to write and send receipts."
      footer={
        <>
          New here? <Link to="/register">Create a business account</Link>
        </>
      }
    >
      <form onSubmit={submit} className="form" aria-busy={busy}>
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            autoFocus
          />
        </label>
        <label>
          <span className="label-row">
            Password
            <Link to="/forgot-password" className="small-link">
              Forgot password?
            </Link>
          </span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-block" disabled={busy}>
          <Icon name="login" /> {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="or">or</p>
        <Link to="/guest" className="btn btn-secondary btn-block">
          <Icon name="receipt" /> Continue as guest
        </Link>
      </form>
    </AuthLayout>
  );
}
