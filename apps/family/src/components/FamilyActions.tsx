'use client';

import React, { useState } from 'react';

interface Props {
  elderId: string;
  supabaseUrl: string;
  accessToken: string;
}

const BUTTONS = [
  { id: 'send-heart', label_nl: 'Stuur een hart', tone: 'primary' as const, message: { type: 'tekst', content_nl: '❤️', content_en: '❤️' } },
  { id: 'send-voice', label_nl: 'Spraakbericht', tone: 'secondary' as const, message: { type: 'voice_note', content_nl: 'Spraakbericht onderweg.', content_en: 'Voice message on the way.' } },
  { id: 'checkin-now', label_nl: 'Vriendelijke check-in', tone: 'safe' as const, message: { type: 'tekst', content_nl: 'Hoe gaat het? Ik denk aan je.', content_en: 'How are you? Thinking of you.' } },
];

export function FamilyActions({ elderId, supabaseUrl, accessToken }: Props) {
  const [status, setStatus] = useState<string | null>(null);

  async function send(btn: typeof BUTTONS[number]) {
    setStatus(null);
    try {
      const response = await fetch(`${supabaseUrl}/functions/v1/fn-family-message-send`, {
        method: 'POST',
        headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          elder_id: elderId,
          sender_role: 'family',
          message_type: btn.message.type,
          content_nl: btn.message.content_nl,
          content_en: btn.message.content_en,
        }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error((json as { error?: string }).error ?? 'Send failed');
      setStatus(`${btn.label_nl} verzonden.`);
    } catch (error) {
      setStatus(String((error as Error).message ?? error));
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {BUTTONS.map((btn) => (
          <button key={btn.id} data-action={btn.id} onClick={() => send(btn)} style={actionButtonStyle(btn.tone)}>
            {btn.label_nl}
          </button>
        ))}
      </div>
      {status ? <p style={{ fontWeight: 700, marginTop: 12 }}>{status}</p> : null}
    </div>
  );
}

function actionButtonStyle(tone: 'primary' | 'secondary' | 'safe'): React.CSSProperties {
  const bg = tone === 'primary' ? '#2C3E6B' : tone === 'safe' ? '#4A7B5A' : '#FFFFFF';
  const fg = tone === 'secondary' ? '#2C3E6B' : '#FFFFFF';
  return { background: bg, color: fg, padding: '12px 18px', borderRadius: 18, fontWeight: 900, border: tone === 'secondary' ? '2px solid #2C3E6B' : 'none', minHeight: 56, cursor: 'pointer' };
}
