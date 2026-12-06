import React, { useState } from 'react';
import { AlertCircle, KeyRound, Lock, Mail, User, X } from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import { ApiClientError } from '../../services/learnmateApi';
import { Badge, Button } from '../ui/Primitives';

export function AuthModal() {
  const { authModalOpen, setAuthModalOpen, login, register, backendHealth, backendReachable } =
    useAppState();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [institution, setInstitution] = useState('');
  const [semester, setSemester] = useState<number>(5);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  if (!authModalOpen) return null;

  const supabaseReady = Boolean(backendHealth?.supabase_configured);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        const res = await register({
          email: email.trim(),
          password,
          full_name: fullName.trim(),
          institution: institution.trim(),
          branch: 'CSE',
          semester,
        });
        if (res.confirmationRequired) {
          setInfoMsg(
            'Registration succeeded. Please verify your email address in Supabase before signing in.'
          );
          setMode('login');
        }
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(`${err.message} (${err.code})`);
      } else {
        setErrorMsg('Authentication request failed. Check backend connectivity.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#242522]/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="LearnMate Account Authentication"
    >
      <div className="w-full max-w-md rounded-lg border border-[#DED9CD] bg-[#FDFCF9] p-6">
        <div className="flex items-start justify-between gap-3 border-b border-[#DED9CD] pb-4">
          <div>
            <Badge variant="terracotta">Supabase Auth + RLS</Badge>
            <h2 className="mt-2 font-serif-editorial text-2xl text-[#242522]">
              {mode === 'login' ? 'Sign in to LearnMate' : 'Create student account'}
            </h2>
            <p className="mt-1 text-xs text-[#77766F]">
              Sessions, knowledge gaps, and practice history persist privately under Row Level Security.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            className="cursor-pointer rounded-md border border-[#DED9CD] p-1.5 text-[#77766F] hover:bg-[#EFEBE1] hover:text-[#242522]"
            aria-label="Close sign in dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!backendReachable && (
          <div className="mt-4 flex items-start gap-2 rounded-md border border-[#D65A3A]/40 bg-[#D65A3A]/10 p-3 text-xs text-[#242522]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D65A3A]" />
            <span>
              FastAPI backend is not reachable at this origin. Start the backend server or configure{' '}
              <code>VITE_API_BASE_URL</code>.
            </span>
          </div>
        )}

        {backendReachable && !supabaseReady && (
          <div className="mt-4 flex items-start gap-2 rounded-md border border-[#E6B653]/60 bg-[#E6B653]/15 p-3 text-xs text-[#242522]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#8F6510]" />
            <span>
              Backend reports <code>supabase_configured: false</code>. Set valid Supabase credentials in{' '}
              <code>backend/.env</code> to enable real account registration and login.
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 rounded-md border border-[#D65A3A]/40 bg-[#D65A3A]/10 p-3 text-xs text-[#8E321B]">
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div className="mt-4 rounded-md border border-[#71866A]/40 bg-[#71866A]/15 p-3 text-xs text-[#3C4E37]">
            {infoMsg}
          </div>
        )}

        <div className="mt-4 flex gap-2 rounded-md border border-[#DED9CD] bg-[#EFEBE1] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg(null);
            }}
            className={`flex-1 cursor-pointer rounded py-1.5 transition-colors ${
              mode === 'login' ? 'bg-[#FDFCF9] text-[#242522]' : 'text-[#77766F] hover:text-[#242522]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setErrorMsg(null);
            }}
            className={`flex-1 cursor-pointer rounded py-1.5 transition-colors ${
              mode === 'register' ? 'bg-[#FDFCF9] text-[#242522]' : 'text-[#77766F] hover:text-[#242522]'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {mode === 'register' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#242522]">Full Name</label>
                <div className="relative">
                  <User className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#77766F]" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-md border border-[#DED9CD] bg-[#F7F5EF] py-2 pr-3 pl-9 text-sm text-[#242522]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#242522]">College</label>
                  <input
                    type="text"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    placeholder="B.Tech Institute"
                    className="w-full rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-3 py-2 text-sm text-[#242522]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#242522]">Semester</label>
                  <select
                    value={semester}
                    onChange={(e) => setSemester(Number(e.target.value))}
                    className="w-full rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-3 py-2 text-sm text-[#242522]"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <option key={s} value={s}>
                        Sem {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[#242522]">Email</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#77766F]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@university.edu.in"
                className="w-full rounded-md border border-[#DED9CD] bg-[#F7F5EF] py-2 pr-3 pl-9 text-sm text-[#242522]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#242522]">Password</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#77766F]" />
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-md border border-[#DED9CD] bg-[#F7F5EF] py-2 pr-3 pl-9 text-sm text-[#242522]"
              />
            </div>
          </div>

          <div className="pt-2">
            <Button type="submit" disabled={submitting} className="w-full">
              <KeyRound className="h-4 w-4" />
              {submitting
                ? 'Connecting...'
                : mode === 'login'
                ? 'Sign In'
                : 'Create Persistent Account'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
