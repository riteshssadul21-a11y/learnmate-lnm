import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AppStateProvider } from './context/AppStateContext';
import { AppShell } from './components/layout/AppShell';
import { HomePage } from './pages/HomePage';
import { LearnPage } from './pages/LearnPage';
import { SubjectsPage } from './pages/SubjectsPage';
import { PracticePage } from './pages/PracticePage';
import { ProgressPage } from './pages/ProgressPage';
import { SlipModePage } from './pages/SlipModePage';
import { CodeAutopsyPage } from './pages/CodeAutopsyPage';
import { RevisionPlannerPage } from './pages/RevisionPlannerPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  return (
    <ThemeProvider>
      <AppStateProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell />}>
              {/* Primary 5 Destinations */}
              <Route path="/" element={<HomePage />} />
              <Route path="/learn" element={<LearnPage />} />
              <Route path="/tutor" element={<LearnPage />} />
              <Route path="/subjects" element={<SubjectsPage />} />
              <Route path="/knowledge" element={<SubjectsPage />} />
              <Route path="/practice" element={<PracticePage />} />
              <Route path="/arena" element={<PracticePage />} />
              <Route path="/progress" element={<ProgressPage />} />
              <Route path="/analytics" element={<ProgressPage />} />

              {/* Preserved Secondary Tools & Account */}
              <Route path="/tools/code-autopsy" element={<CodeAutopsyPage />} />
              <Route path="/code-autopsy" element={<CodeAutopsyPage />} />
              <Route path="/tools/slip-mode" element={<SlipModePage />} />
              <Route path="/slip-mode" element={<SlipModePage />} />
              <Route path="/tools/revision" element={<RevisionPlannerPage />} />
              <Route path="/revision" element={<RevisionPlannerPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AppStateProvider>
    </ThemeProvider>
  );
}

export default App;
