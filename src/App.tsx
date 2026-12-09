import { useState } from 'react';
import { Icon, type IconName } from './components/Icon';
import { useAppData } from './storage/AppDataContext';
import { Starfield } from './components/Starfield';
import { useTheme } from './components/useTheme';
import { BuildScreen } from './features/build/BuildScreen';
import { InventoryScreen } from './features/inventory/InventoryScreen';
import { CourseScreen } from './features/course/CourseScreen';
import { RpmScreen } from './features/rpm/RpmScreen';
import { SettingsScreen } from './features/settings/SettingsScreen';
import { RegulationSettingsScreen } from './features/regulation/RegulationSettingsScreen';

export type Tab = 'build' | 'course' | 'parts' | 'rpm' | 'settings';

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'build', label: '試作', icon: 'build' },
  { id: 'course', label: 'コース対策', icon: 'tune' },
  { id: 'parts', label: 'パーツ', icon: 'inventory_2' },
  { id: 'rpm', label: '回転数', icon: 'cyclone' },
  { id: 'settings', label: '設定', icon: 'settings' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('build');
  const [regSettings, setRegSettings] = useState(false);
  const { warning, dismissWarning } = useAppData();
  const { pref, theme, setPref } = useTheme();

  let content;
  if (tab === 'settings' && regSettings) content = <RegulationSettingsScreen onBack={() => setRegSettings(false)} />;
  else if (tab === 'build') content = <BuildScreen />;
  else if (tab === 'course') content = <CourseScreen />;
  else if (tab === 'parts') content = <InventoryScreen />;
  else if (tab === 'rpm') content = <RpmScreen />;
  else content = <SettingsScreen onOpenRegulationSettings={() => setRegSettings(true)} themePref={pref} onThemeChange={setPref} />;

  return (
    <div className="app">
      <Starfield />
      <nav className="tabbar" aria-label="機能の切り替え">
        <div className="tabbar-brand">
          <span className="brand-mark" aria-hidden />
          MACHINE LAB
          <small>MINI 4WD</small>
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
              <Icon name={t.icon} filled={tab === t.id} />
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
          <Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} />
          <span className="theme-toggle-label">{theme === 'dark' ? 'ライト' : 'ダーク'}</span>
        </button>
      </nav>
      <main className="main">
        {warning && (
          <div className="banner banner--warn app-warning" role="alert">
            <span>{warning}</span>
            <button type="button" className="icon-btn" onClick={dismissWarning} aria-label="閉じる">
              <Icon name="close" />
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
