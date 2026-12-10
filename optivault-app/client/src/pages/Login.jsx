import React, { useState } from 'react';
import { apiRequest, setAuthToken } from '../api';

const DEMO_ACCOUNTS = [
  { label: 'Admin 1 (Manager)', username: 'admin', password: '123' },
  { label: 'Admin 2 (Manager)', username: 'admin2', password: '123' },
  { label: 'Optometrist 1', username: 'optom1', password: '123' },
  { label: 'Optometrist 2', username: 'optom2', password: '123' },
  { label: 'Salesperson 1', username: 'sales1', password: '123' },
  { label: 'Salesperson 2', username: 'sales2', password: '123' },
];

export default function Login({ onLoginSuccess }) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setAuthToken(res.token);
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 21,
      background: 'radial-gradient(circle at 30% 20%, rgba(29,78,216,0.14) 0%, transparent 50%), radial-gradient(circle at 80% 80%, rgba(15,118,110,0.12) 0%, transparent 45%), #0b1220',
    }}>
      <div style={{
        width: '100%',
        maxWidth: 460,
        background: '#ffffff',
        borderRadius: 26,
        padding: 21,
        boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
        border: '1px solid rgba(255,255,255,0.15)',
      }}>
        {/* Concentric Brand Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 13,
          padding: 13,
          borderRadius: 13,
          background: '#0f172a',
          color: '#ffffff',
          marginBottom: 21,
        }}>
          <div className="concentric-mark" aria-hidden="true">
            <div className="concentric-mark-core" />
          </div>
          <div>
            <h1 style={{ fontSize: '1.272rem', fontWeight: 700, lineHeight: 1.15 }}>OptiVault</h1>
            <p style={{ fontSize: '0.78rem', color: '#94a3b8' }}>Optical Shop Management · Staff Sign In</p>
          </div>
        </div>

        {error && <div className="alert-box alert-error">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
          <div className="form-group">
            <label>Username</label>
            <input
              required
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. admin, optom, sales1"
            />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%', padding: '12px' }}>
            {loading ? 'Signing in...' : 'Sign In to OptiVault'}
          </button>
        </form>

        {/* Role Credentials Quick-Fill Panel */}
        <div className="inner-panel" style={{ marginTop: 21 }}>
          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.4px', marginBottom: 8 }}>
            Staff Accounts (Click to Fill)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.username}
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ textAlign: 'left', padding: '8px 10px' }}
                onClick={() => { setUsername(acc.username); setPassword(acc.password); }}
              >
                <div style={{ fontWeight: 700 }}>{acc.label}</div>
                <div style={{ fontSize: '0.72rem', color: '#475569' }}>
                  <code>{acc.username}</code> / <code>{acc.password}</code>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
