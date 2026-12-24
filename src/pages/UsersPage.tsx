import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users } from 'lucide-react';
import TransactionListPage from '../components/ui/TransactionListPage';
import api from '../lib/api';
import { useAuth } from '../lib/authContext';
import { toast } from 'react-toastify';

// Admin manages another user's authenticator-app 2FA.
function TwoFactorModal({ target, onClose, onChanged }: { target: any; onClose: () => void; onChanged: () => void }) {
  const [enabled, setEnabled] = useState(Boolean(target.totp_enabled));
  const [setup, setSetup] = useState<{ secret: string; qrDataUrl: string } | null>(null);
  const [code, setCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const post = (path: string, body: object = {}) =>
    api<any>(path, { method: 'POST', body: JSON.stringify({ userId: target.id, ...body }) });

  const start = () => run(async () => { setSetup(await post('/auth/2fa/setup')); setCode(''); });
  const confirm = () => run(async () => {
    const res = await post('/auth/2fa/enable', { code });
    setBackupCodes(res.backupCodes); setSetup(null); setEnabled(true); onChanged();
    toast.success('Two-factor authentication enabled');
  });
  const turnOff = () => run(async () => {
    await post('/auth/2fa/disable');
    setEnabled(false); setBackupCodes(null); onChanged();
    toast.success('Two-factor authentication turned off');
  });

  const btn = 'px-4 py-2 text-sm font-semibold rounded-lg text-white disabled:opacity-50';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-5 space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-gray-900">2FA for {target.full_name || target.username}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-lg leading-none">×</button>
        </div>
        <p className="text-sm text-gray-600">Status: <b>{enabled ? 'On' : 'Off'}</b></p>

        {backupCodes && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
            <p className="text-xs font-semibold text-amber-800 mb-2">Give these backup codes to the user. They are shown only once.</p>
            <div className="grid grid-cols-2 gap-1 font-mono text-sm">{backupCodes.map((c) => <span key={c}>{c}</span>)}</div>
          </div>
        )}

        {!enabled && !setup && <button disabled={busy} onClick={start} className={`${btn} bg-blue-600`}>Set up authenticator</button>}

        {!enabled && setup && (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">1. The user scans this QR code with their authenticator app (on their own phone).</p>
            <img src={setup.qrDataUrl} alt="2FA QR code" className="w-44 h-44" />
            <p className="text-xs text-gray-500">Manual key: <span className="font-mono">{setup.secret}</span></p>
            <p className="text-sm text-gray-600">2. Enter the 6-digit code from the user's app.</p>
            <div className="flex gap-2">
              <input className="w-40 px-3 py-2 border border-gray-300 rounded-lg text-center tracking-widest" value={code} onChange={(e) => setCode(e.target.value)} placeholder="000000" maxLength={6} inputMode="numeric" />
              <button disabled={busy || code.length < 6} onClick={confirm} className={`${btn} bg-emerald-600`}>Verify and enable</button>
            </div>
          </div>
        )}

        {enabled && <button disabled={busy} onClick={turnOff} className={`${btn} bg-red-600`}>Turn off 2FA</button>}
      </div>
    </div>
  );
}

export default function UsersPage() {
  const navigate = useNavigate();
  const [twoFaUser, setTwoFaUser] = useState<any | null>(null);
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role_code === 'ADMIN';
  const [stats, setStats] = useState({ total: 0, active: 0 });
  const [refreshKey, setRefreshKey] = useState(0);

  const fetchStats = useCallback(async () => {
    try {
      const res = await api<{ data: any[] }>('/users?limit=1000');
      const users = res.data || [];
      setStats({ total: users.length, active: users.filter((u: any) => u.status === 'Active').length });
    } catch {}
  }, []);

  useEffect(() => { fetchStats(); }, [fetchStats, refreshKey]);

  const openAdd = () => {
    navigate('/users/new');
  };

  const openEdit = (row: any) => {
    navigate(`/users/${row.id}`);
  };

  const columns = [
    { key: 'username', header: 'Username', sortable: true, render: (row: any) => <span className="font-mono text-xs font-medium text-blue-700">{row.username}</span> },
    { key: 'full_name', header: 'Full Name', sortable: true, render: (row: any) => <span className="font-medium text-gray-900">{row.full_name}</span> },
    { key: 'email', header: 'Email', sortable: true, render: (row: any) => <span className="text-xs text-gray-600">{row.email}</span> },
    { key: 'status', header: 'Status', sortable: true, render: (row: any) => (
      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${row.status === 'Active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-600 border border-red-200'}`}>
        <span className={`w-1.5 h-1.5 rounded-full ${row.status === 'Active' ? 'bg-emerald-500' : 'bg-red-400'}`} />
        {row.status}
      </span>
    )},
    ...(isAdmin ? [{ key: 'totp_enabled', header: '2FA', render: (row: any) => (
      <button
        onClick={(e) => { e.stopPropagation(); setTwoFaUser(row); }}
        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${row.totp_enabled ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-gray-50 text-gray-600 border-gray-200'}`}
      >
        {row.totp_enabled ? 'On' : 'Off'} · Manage
      </button>
    )}] : []),
  ];

  const statCards = [
    { label: 'Total Users', value: stats.total, color: 'text-blue-900', bg: 'bg-blue-50 border-blue-200', iconColor: 'from-blue-500 to-indigo-600' },
    { label: 'Active', value: stats.active, color: 'text-emerald-900', bg: 'bg-emerald-50 border-emerald-200', iconColor: 'from-emerald-500 to-green-600' },
  ];

  const filterOptions = [
    { key: 'status', label: 'Status', options: [{ value: 'Active', label: 'Active' }, { value: 'Inactive', label: 'Inactive' }] },
  ];

  const handleDelete = async (id: number) => {
    const res = await api(`/users/${id}`, { method: 'DELETE' });
    toast.success(res.message || 'User deleted!');
    setRefreshKey(k => k + 1);
    fetchStats();
  };

  return (
    <>
    {twoFaUser && <TwoFactorModal target={twoFaUser} onClose={() => setTwoFaUser(null)} onChanged={() => setRefreshKey(k => k + 1)} />}
    <TransactionListPage
      key={refreshKey}
      title="Users"
      subtitle="Manage system users and access"
      icon={<Users size={20} className="text-white" />}
      iconColor="from-blue-600 to-indigo-700"
      apiEndpoint="/users"
      columns={columns}
      statCards={statCards}
      filterOptions={filterOptions}
      addButtonLabel="Add User"
      onAdd={openAdd}
      onEdit={openEdit}
      onDelete={handleDelete}
      deleteTitle="Delete User"
      deleteMessage="Are you sure you want to delete this user?"
      searchPlaceholder="Search users..."
      enableBulkDelete={false}
    />
    </>
  );
}
