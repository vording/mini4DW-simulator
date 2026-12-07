import { useState } from 'react';
import { useAppData } from './storage/AppDataContext';
import { SpeedScreen } from './features/speed/SpeedScreen';
import { RegulationScreen } from './features/regulation/RegulationScreen';
import { RegulationSettingsScreen } from './features/regulation/RegulationSettingsScreen';
import { InventoryScreen } from './features/inventory/InventoryScreen';
import { SettingsScreen } from './features/settings/SettingsScreen';

export type Tab = 'speed' | 'regulation' | 'inventory';
export type SubScreen = 'settings' | 'regulationSettings' | null;

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'speed', label: '速度計算', icon: '⚡' },
  { id: 'regulation', label: '車検', icon: '✅' },
  { id: 'inventory', label: 'パーツ', icon: '🧰' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('speed');
  const [sub, setSub] = useState<SubScreen>(null);
  const { warning, dismissWarning } = useAppData();

  const openSettings = () => setSub('settings');
  const back = () => setSub(null);

  let content;
  if (sub === 'settings') content = <SettingsScreen onBack={back} />;
  else if (sub === 'regulationSettings') content = <RegulationSettingsScreen onBack={back} />;
  else if (tab === 'speed') content = <SpeedScreen onOpenSettings={openSettings} />;
  else if (tab === 'regulation')
    content = <RegulationScreen onOpenRegulationSettings={() => setSub('regulationSettings')} />;
  else content = <InventoryScreen />;

  return (
    <div className="app">
      <nav className="tabbar" aria-label="機能の切り替え">
        <div className="tabbar-brand">ミニ四駆<br />レース準備</div>
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`tab${tab === t.id && sub === null ? ' is-active' : ''}`}
            aria-current={tab === t.id && sub === null ? 'page' : undefined}
            onClick={() => {
              setTab(t.id);
              setSub(null);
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
          className={`tab tab--settings${sub === 'settings' ? ' is-active' : ''}`}
          onClick={openSettings}
        >
          <span className="tab-icon" aria-hidden>
            ⚙️
          </span>
          <span className="tab-label">設定</span>
        </button>
      </nav>
      <main className="main">
        {warning && (
          <div className="banner banner--error" role="alert">
            <span>{warning}</span>
            <button type="button" className="icon-btn" onClick={dismissWarning} aria-label="閉じる">
              ✕
            </button>
          </div>
        )}
        {content}
      </main>
    </div>
  );
}
