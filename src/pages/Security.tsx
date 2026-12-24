import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { ShieldCheck, ShieldOff } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../lib/authContext';

export default function Security() {
  const { user } = useAuth();
  if (user && user.role_code !== 'ADMIN') return <Navigate to="/dashboard" replace />;
  return <SecurityContent />;
}

function SecurityContent() {
  const { user } = useAuth();
  const [enabled, setEnabled] = useState(Boolean(user?.totp_enabled));
  const [setup, setSetup] = useState<{ secret: string; qrDataUrl: string } | null>(null);
  const [code, setCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  const persistFlag = (value: boolean) => {
    setEnabled(value);
    try {
      const raw = localStorage.getItem('tannery_user');
      if (raw) localStorage.setItem('tannery_user', JSON.stringify({ ...JSON.parse(raw), totp_enabled: value ? 1 : 0 }));
    } catch { /* ignore */ }
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  const startSetup = () => run(async () => {
    setSetup(await api<{ secret: string; qrDataUrl: string }>('/auth/2fa/setup', { method: 'POST' }));
    setCode('');
  });

  const confirm = () => run(async () => {
    const res = await api<{ backupCodes: string[] }>('/auth/2fa/enable', { method: 'POST', body: JSON.stringify({ code }) });
    setBackupCodes(res.backupCodes);
    setSetup(null);
    setCode('');
    persistFlag(true);
    toast.success('Two-factor authentication enabled');
  });

  const disable = () => run(async () => {
    await api('/auth/2fa/disable', { method: 'POST', body: JSON.stringify({ code }) });
    setCode('');
    persistFlag(false);
    toast.success('Two-factor authentication disabled');
  });

  const regenerate = () => run(async () => {
    const res = await api<{ backupCodes: string[] }>('/auth/2fa/backup-codes', { method: 'POST', body: JSON.stringify({ code }) });
    setBackupCodes(res.backupCodes);
    setCode('');
  });

  const input = 'w-48 px-3 py-2 border border-gray-300 rounded-lg text-center tracking-widest';
  const btn = 'px-4 py-2 text-sm font-semibold rounded-lg text-white disabled:opacity-50';

  return (
    <div className="max-w-xl space-y-5">
      <h1 className="text-xl font-extrabold text-gray-900">Security</h1>
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 font-bold text-gray-800">
          {enabled ? <ShieldCheck className="text-emerald-600" size={20} /> : <ShieldOff className="text-gray-400" size={20} />}
          Two-factor authentication: {enabled ? 'On' : 'Off'}
        </div>

        {backupCodes && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
            <p className="text-sm font-semibold text-amber-800 mb-2">Save these backup codes now. They are shown only once. Each works one time if you lose your phone.</p>
            <div className="grid grid-cols-2 gap-1 font-mono text-sm">{backupCodes.map((c) => <span key={c}>{c}</span>)}</div>
            <button className="mt-3 text-xs underline text-amber-800" onClick={() => setBackupCodes(null)}>I have saved them</button>
          </div>
        )}

        {!enabled && !setup && (
          <button disabled={busy} onClick={startSetup} className={`${btn} bg-blue-600`}>Set up authenticator app</button>
        )}

        {!enabled && setup && (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">1. Open Google or Microsoft Authenticator and scan this QR code.</p>
            <img src={setup.qrDataUrl} alt="2FA QR code" className="w-48 h-48" />
            <p className="text-xs text-gray-500">Cannot scan? Enter this key manually: <span className="font-mono">{setup.secret}</span></p>
            <p className="text-sm text-gray-600">2. Enter the 6-digit code shown in the app.</p>
            <div className="flex gap-2">
              <input className={input} value={code} onChange={(e) => setCode(e.target.value)} placeholder="000000" inputMode="numeric" maxLength={6} />
              <button disabled={busy || code.length < 6} onClick={confirm} className={`${btn} bg-emerald-600`}>Verify and enable</button>
            </div>
          </div>
        )}

        {enabled && (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">Enter a current code from your app (or a backup code) to change these settings.</p>
            <input className={input} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code" />
            <div className="flex gap-2">
              <button disabled={busy || !code} onClick={regenerate} className={`${btn} bg-blue-600`}>New backup codes</button>
              <button disabled={busy || !code} onClick={disable} className={`${btn} bg-red-600`}>Turn off 2FA</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
