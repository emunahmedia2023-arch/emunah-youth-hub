import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Lock, Mail, Sparkles } from 'lucide-react';

import { useAuth } from './AuthProvider';

export default function LoginPage() {
  const { user, signIn, authLoading } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  if (!authLoading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setSubmitting(true);
    setErrorMessage('');

    const { error } = await signIn(email.trim(), password);

    if (error) {
      setErrorMessage(error.message);
      setSubmitting(false);
      return;
    }

    setSubmitting(false);
  }

  return (
    <main className="login-shell">
      <section className="login-hero">
        <div className="brand-orb">
          <Sparkles size={34} />
        </div>

        <p className="eyebrow">Emunah Youth Hub</p>
        <h1>Connect. Disciple. Care. Serve.</h1>
        <p className="login-description">
          A youth ministry management system for Bible study, programs,
          follow-up, prayer, e-library, serving teams, and discipleship growth.
        </p>
      </section>

      <section className="login-card">
        <div>
          <p className="eyebrow">Admin Login</p>
          <h2>Welcome back</h2>
          <p className="muted">
            Sign in using the account you created in Supabase Auth.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <label>
            Email
            <div className="input-wrap">
              <Mail size={18} />
              <input
                type="email"
                placeholder="admin@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
          </label>

          <label>
            Password
            <div className="input-wrap">
              <Lock size={18} />
              <input
                type="password"
                placeholder="Your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
          </label>

          {errorMessage && <div className="error-box">{errorMessage}</div>}

          <button className="primary-button" type="submit" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
}