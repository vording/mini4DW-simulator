import { useState } from 'react';
import { useAppData } from './storage/AppDataContext';
import { Starfield } from './components/Starfield';
import { useTheme } from './components/useTheme';
import { BuildScreen } from './features/build/BuildScreen';
import { InventoryScreen } from './features/inventory/InventoryScreen';
import { RpmScreen } from './features/rpm/RpmScreen';
import { SettingsScreen } from './features/settings/SettingsScreen';
import { RegulationSettingsScreen } from './features/regulation/RegulationSettingsScreen';

export type Tab = 'build' | 'parts' | 'rpm' | 'settings';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'build', label: '試作', icon: '🏎️' },
  { id: 'parts', label: 'パーツ', icon: '🧰' },
  { id: 'rpm', label: '回転数', icon: '🎙️' },
  { id: 'settings', label: '設定', icon: '⚙️' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('build');
  const [regSettings, setRegSettings] = useState(false);
  const { warning, dismissWarning } = useAppData();
  const { pref, theme, setPref } = useTheme();

  let content;
  if (tab === 'settings' && regSettings) content = <RegulationSettingsScreen onBack={() => setRegSettings(false)} />;
  else if (tab === 'build') content = <BuildScreen />;
  else if (tab === 'parts') content = <InventoryScreen />;
  else if (tab === 'rpm') content = <RpmScreen />;
  else content = <SettingsScreen onOpenRegulationSettings={() => setRegSettings(true)} themePref={pref} onThemeChange={setPref} />;

  return (
    <div className="app">
      <Starfield />
      <nav className="tabbar" aria-label="機能の切り替え">
        <div className="tabbar-brand">
          <span className="brand-mark" aria-hidden />
          MINI 4WD
          <small>RACE LAB</small>
        </div>
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`tab${tab === t.id ? ' is-active' : ''}`}
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => {
              setTab(t.id);
              setRegSettings(false);
              window.scrollTo(0, 0);
            }}
          >
            <span className="tab-icon" aria-hidden>
              {t.icon}
            </span>
            <span className="tab-label">{t.label}</span>
          </button>
        ))}
        <button
          type="button"
          className="theme-toggle"
          onClick={() => setPref(theme === 'dark' ? 'light' : 'dark')}
          aria-label={theme === 'dark' ? 'ライトモードにする' : 'ダークモードにする'}
          title={theme === 'dark' ? 'ライトモードにする' : 'ダークモードにする'}
        >
          <span aria-hidden>{theme === 'dark' ? '☀️' : '🌙'}</span>
          <span className="theme-toggle-label">{theme === 'dark' ? 'ライト' : 'ダーク'}</span>
        </button>
      </nav>
      <main className="main">
        {warning && (
          <div className="banner banner--warn app-warning" role="alert">
            <span>{warning}</span>
            <button type="button" className="icon-btn" onClick={dismissWarning} aria-label="閉じる">
              ✕
            </button>
          </div>
        )}
        <div className="screen-anim" key={`${tab}-${regSettings}`}>
          {content}
        </div>
      </main>
    </div>
  );
}
