import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Database, LogIn, Server, Shield, User } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useStrings } from '../i18n/translations';
import { UNIVERSITIES } from '../services/mock/mockData';
import type { PreferredLanguage, UniversityId } from '../types';
import { Badge, Button, Card } from '../components/ui/Primitives';

export function SettingsPage() {
  const navigate = useNavigate();
  const {
    isAuthenticated,
    authUser,
    setAuthModalOpen,
    logout,
    updateAccountProfile,
    preferredLanguage,
    setPreferredLanguage,
    universityId,
    setUniversityId,
    backendHealth,
    backendReachable,
    refreshBackendHealth,
  } = useAppState();

  const t = useStrings(preferredLanguage);
  const [fullName, setFullName] = useState(authUser?.full_name || '');
  const [institution, setInstitution] = useState(authUser?.institution || '');
  const [branch, setBranch] = useState(authUser?.branch || 'CSE');
  const [semester, setSemester] = useState<number>(authUser?.semester || 5);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFullName(authUser?.full_name || '');
    setInstitution(authUser?.institution || '');
    setBranch(authUser?.branch || 'CSE');
    setSemester(authUser?.semester || 5);
  }, [authUser]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateAccountProfile({
        full_name: fullName.trim(),
        institution: institution.trim(),
        branch,
        semester,
        preferred_language: preferredLanguage,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="border-b border-[#DED9CD] pb-4">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-[#D65A3A]">
          Account &amp; System Diagnostics
        </span>
        <h1 className="mt-1 font-serif-editorial text-3xl text-[#242522]">
          Student Profile &amp; Backend Status
        </h1>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#242522]">
              <User className="h-4 w-4 text-[#D65A3A]" />
              <span>Authenticated Profile</span>
            </div>
            <Badge variant={isAuthenticated ? 'sage' : 'outline'}>
              {isAuthenticated ? 'Signed In' : 'Not Signed In'}
            </Badge>
          </div>

          {!isAuthenticated ? (
            <div className="rounded-md border border-[#DED9CD] bg-[#F7F5EF] p-4 text-xs text-[#77766F] space-y-3">
              <p>{t.common.authRequiredBody}</p>
              <Button size="sm" onClick={() => setAuthModalOpen(true)}>
                <LogIn className="h-3.5 w-3.5" />
                {t.nav.signIn}
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#242522]">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-3 py-2 text-sm text-[#242522]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#242522]">Institution</label>
                <input
                  type="text"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  className="w-full rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-3 py-2 text-sm text-[#242522]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#242522]">Branch</label>
                <select
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="w-full rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-3 py-2 text-sm text-[#242522]"
                >
                  <option value="CSE">Computer Science &amp; Engineering (CSE)</option>
                  <option value="CE">Computer Engineering (CE)</option>
                  <option value="IT">Information Technology (IT)</option>
                  <option value="AIDS">AI &amp; Data Science (AI&amp;DS)</option>
                </select>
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
                      Semester {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 border-t border-[#DED9CD] pt-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#242522]">
                University Syllabus Pattern
              </label>
              <select
                value={universityId}
                onChange={(e) => setUniversityId(e.target.value as UniversityId)}
                className="w-full rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-3 py-2 text-sm text-[#242522]"
              >
                {Object.values(UNIVERSITIES).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#242522]">
                Interface &amp; Tutor Language
              </label>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as PreferredLanguage)}
                className="w-full rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-3 py-2 text-sm text-[#242522]"
              >
                <option value="en">English (EN)</option>
                <option value="hi">हिन्दी (HI)</option>
                <option value="mr">मराठी (MR)</option>
              </select>
            </div>
          </div>

          {isAuthenticated && (
            <div className="flex flex-wrap gap-2 pt-2">
              <Button disabled={saving} onClick={() => void handleSave()}>
                <CheckCircle2 className="h-4 w-4" />
                {saving ? 'Saving...' : t.common.save}
              </Button>
              <Button variant="outline" onClick={() => void logout()}>
                {t.nav.signOut}
              </Button>
            </div>
          )}
        </Card>

        {/* System Diagnostics */}
        <Card className="space-y-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#242522]">
              <Server className="h-4 w-4 text-[#D65A3A]" />
              <span>Backend &amp; Database Status</span>
            </div>
            <Button size="sm" variant="outline" onClick={() => void refreshBackendHealth()}>
              Refresh
            </Button>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-3 py-2">
              <span className="text-[#77766F]">FastAPI Backend</span>
              <Badge variant={backendReachable ? 'sage' : 'terracotta'}>
                {backendReachable ? 'Reachable' : 'Unreachable'}
              </Badge>
            </div>
            <div className="flex items-center justify-between rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-3 py-2">
              <span className="text-[#77766F]">Gemini AI Engine</span>
              <Badge variant={backendHealth?.gemini_configured ? 'sage' : 'ochre'}>
                {backendHealth?.gemini_configured ? backendHealth.model : 'Not Configured'}
              </Badge>
            </div>
            <div className="flex items-center justify-between rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-3 py-2">
              <span className="text-[#77766F] flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5" />
                Supabase PostgreSQL
              </span>
              <Badge variant={backendHealth?.supabase_configured ? 'sage' : 'ochre'}>
                {backendHealth?.supabase_configured ? 'Configured' : 'Pending Env Keys'}
              </Badge>
            </div>
            <div className="flex items-center justify-between rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-3 py-2">
              <span className="text-[#77766F] flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5" />
                Persistence Mode
              </span>
              <span className="font-mono text-[11px] text-[#242522]">
                {backendHealth?.persistence_mode || 'unknown'}
              </span>
            </div>
          </div>

          <div className="border-t border-[#DED9CD] pt-3 space-y-2">
            <div className="text-xs font-semibold text-[#242522]">Preserved Secondary Labs</div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => navigate('/tools/code-autopsy')}>
                Code Autopsy
              </Button>
              <Button size="sm" variant="secondary" onClick={() => navigate('/tools/slip-mode')}>
                Slip Mode
              </Button>
              <Button size="sm" variant="secondary" onClick={() => navigate('/tools/revision')}>
                Revision Rescue
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
