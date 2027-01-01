import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users
} from 'lucide-react';
import {
  createUser,
  deleteUser,
  listUsers,
  resetUserPassword,
  updateUser
} from '../api';
import type { AppUser, UserRole } from '../types';

const ROLE_LABELS: Record<UserRole, string> = {
  superadmin: 'Super Admin',
  admin: 'Admin',
  staff: 'OPD Staff'
};

interface UserManagementPageProps {
  currentUser: AppUser;
}

export function UserManagementPage({ currentUser }: UserManagementPageProps) {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create form state
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('staff');
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);

  // Password reset modal state
  const [resetTarget, setResetTarget] = useState<AppUser | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resetting, setResetting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listUsers();
      setUsers(res.users);
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load users' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setMessage(null);
    try {
      const res = await createUser({ username, fullName, role, password });
      setUsers((prev) => [...prev, res.user]);
      setUsername('');
      setFullName('');
      setRole('staff');
      setPassword('');
      setMessage({
        type: 'ok',
        text: `Created ${ROLE_LABELS[res.user.role]} user "${res.user.username}".`
      });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create user' });
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (u: AppUser) => {
    setMessage(null);
    try {
      const res = await updateUser(u.id, { active: !u.active });
      setUsers((prev) => prev.map((x) => (x.id === u.id ? res.user : x)));
      setMessage({
        type: 'ok',
        text: `${res.user.username} is now ${res.user.active ? 'Active' : 'Disabled'}.`
      });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Failed to update user' });
    }
  };

  const handleRoleChange = async (u: AppUser, nextRole: UserRole) => {
    setMessage(null);
    try {
      const res = await updateUser(u.id, { role: nextRole });
      setUsers((prev) => prev.map((x) => (x.id === u.id ? res.user : x)));
      setMessage({ type: 'ok', text: `Updated role for ${res.user.username} to ${ROLE_LABELS[nextRole]}.` });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Failed to update role' });
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetting(true);
    setMessage(null);
    try {
      await resetUserPassword(resetTarget.id, resetPasswordVal);
      setMessage({ type: 'ok', text: `Password reset for "${resetTarget.username}".` });
      setResetTarget(null);
      setResetPasswordVal('');
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Failed to reset password' });
    } finally {
      setResetting(false);
    }
  };

  const handleDelete = async (u: AppUser) => {
    if (!window.confirm(`Permanently delete user "${u.username}"?`)) return;
    setMessage(null);
    try {
      await deleteUser(u.id);
      setUsers((prev) => prev.filter((x) => x.id !== u.id));
      setMessage({ type: 'ok', text: `Deleted user "${u.username}".` });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Failed to delete user' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Users className="w-5 h-5 text-teal-600" />
          <div>
            <h2 className="text-sm font-semibold text-slate-800">User Management (Super Admin Only)</h2>
            <p className="text-xs text-slate-500">
              <strong>Super Admin:</strong> full access including User Management.{' '}
              <strong>Admin:</strong> OPD, Inpatient (IPD), Foreign Patients reports &amp; Mapping Settings.{' '}
              <strong>OPD Staff:</strong> OPD Daily, Monthly &amp; Yearly reports only.
            </p>
          </div>
        </div>
      </div>

      {message && (
        <div
          className={`rounded-xl border p-3 text-xs flex items-center gap-2 ${
            message.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {message.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {message.text}
        </div>
      )}

      {/* Create New User Form */}
      <form onSubmit={handleCreate} className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <UserPlus className="w-4 h-4 text-teal-600" />
          <span>Add New User</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Username</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={32}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. reception1"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. OPD Reception 1"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="staff">OPD Staff (OPD Reports Only)</option>
              <option value="admin">Admin (All Reports &amp; Mappings)</option>
              <option value="superadmin">Super Admin (Full + User Management)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Initial Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 6 characters"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={creating}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {creating ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </div>
      </form>

      {/* Users Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
          <h3 className="text-sm font-semibold text-slate-800">
            Accounts ({users.length})
          </h3>
        </div>
        {loading ? (
          <div className="p-8 text-center text-slate-500 text-xs">Loading users...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-2 font-semibold">Username</th>
                  <th className="text-left px-4 py-2 font-semibold">Full Name</th>
                  <th className="text-left px-4 py-2 font-semibold">Role</th>
                  <th className="text-left px-4 py-2 font-semibold">Status</th>
                  <th className="text-left px-4 py-2 font-semibold">Last Login</th>
                  <th className="text-right px-4 py-2 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-800">
                        {u.username}
                        {isSelf && (
                          <span className="ml-1.5 font-sans text-[10px] px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200">
                            You
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{u.fullName}</td>
                      <td className="px-4 py-2.5">
                        <select
                          value={u.role}
                          disabled={isSelf}
                          onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                          className={`px-2 py-1 text-xs rounded-md border font-medium ${
                            u.role === 'superadmin'
                              ? 'bg-amber-50 border-amber-300 text-amber-900'
                              : u.role === 'admin'
                              ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          } disabled:opacity-60`}
                        >
                          <option value="staff">OPD Staff</option>
                          <option value="admin">Admin</option>
                          <option value="superadmin">Super Admin</option>
                        </select>
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            u.active
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border border-slate-200'
                          }`}
                        >
                          {u.active ? <Shield className="w-3 h-3" /> : <UserX className="w-3 h-3" />}
                          {u.active ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-500 tabular-nums">
                        {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                      </td>
                      <td className="px-4 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setResetPasswordVal('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-100"
                          title="Reset password"
                        >
                          <KeyRound className="w-3 h-3" />
                          Reset PW
                        </button>
                        {!isSelf && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-100"
                            >
                              {u.active ? <UserX className="w-3 h-3" /> : <UserCheck className="w-3 h-3" />}
                              {u.active ? 'Disable' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(u)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-red-200 text-red-600 hover:bg-red-50"
                              title="Delete user"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleResetPassword}
            className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-sm p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-800">
              Reset Password for <span className="font-mono">{resetTarget.username}</span>
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                New Password (min 6 chars)
              </label>
              <input
                type="password"
                required
                minLength={6}
                autoFocus
                value={resetPasswordVal}
                onChange={(e) => setResetPasswordVal(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetting}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {resetting ? 'Saving...' : 'Reset Password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
