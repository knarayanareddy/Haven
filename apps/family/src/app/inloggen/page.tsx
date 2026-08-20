'use client';

import React, { useState } from 'react';

export default function SignInPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/magic-link', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as { error?: string }).error ?? 'Could not send link');
      setSent(true);
    } catch (err) {
      setError(String((err as Error).message ?? err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ display: 'grid', placeItems: 'center', minHeight: '100vh', padding: 32 }}>
      <section style={{ maxWidth: 520, width: '100%', background: '#FFFFFF', borderRadius: 24, padding: 24, border: '1px solid #E8EBF2', boxShadow: '0 14px 40px rgba(44,62,107,.12)' }}>
        <h1 style={{ marginTop: 0, color: '#1A1F2E' }}>Sign in to HAVEN</h1>
        <p style={{ color: '#6B7490' }}>This dashboard requires an authenticated, consent-scoped family session.</p>
        {sent ? (
          <p style={{ color: '#1A1F2E', fontWeight: 700 }}>Check {email} for a sign-in link.</p>
        ) : (
          <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
            <label htmlFor="email" style={{ fontWeight: 800, color: '#1A1F2E' }}>Email</label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@family.example"
              style={{ minHeight: 56, borderRadius: 16, border: '1px solid #E8EBF2', padding: '12px 16px', fontSize: 18 }}
            />
            {error ? <p style={{ color: '#C94A4A', fontWeight: 700 }}>{error}</p> : null}
            <button type="submit" disabled={loading} style={{ minHeight: 56, borderRadius: 16, background: '#2C3E6B', color: '#fff', fontWeight: 900, border: 'none', cursor: 'pointer' }}>
              {loading ? 'Sending…' : 'Send magic link'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
