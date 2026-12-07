import { useRef, useState } from 'react';
import { useAppData } from '../../storage/AppDataContext';
import { exportData, exportFileName, importData } from '../../logic/backup';
import { createDefaultData } from '../../storage/defaults';
import { Panel } from '../../components/Panel';
import type { ThemePref } from '../../components/useTheme';

function BackupSection() {
  const { data, replace } = useAppData();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const doExport = () => {
    const blob = new Blob([exportData(data)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportFileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage({ kind: 'ok', text: 'バックアップファイルを書き出しました。' });
  };

  const onFile = async (file: File) => {
    const text = await file.text();
    const r = importData(text);
    if (!r.ok) {
      setMessage({ kind: 'error', text: `読み込めませんでした：${r.error}` });
      return;
    }
    const d = r.data;
    const summary = `パーツ ${d.parts.length}件・構成 ${d.builds.length}件・レギュレーション ${d.regulationSets.length}件`;
    if (!window.confirm(`現在のデータをすべて上書きします。よろしいですか？\n（${summary}）`)) return;
    replace(d);
    setMessage({ kind: 'ok', text: `読み込みました（${summary}）。${r.migratedFrom ? '以前の形式のファイルを変換しました。' : ''}` });
  };

  return (
    <Panel title="データのバックアップ">
      <p className="note">
        データはこのブラウザ内にだけ保存されています。機種変更やバックアップには JSON ファイルで書き出し・読み込みしてください。
      </p>
      <div className="row-gap row-wrap">
        <button type="button" className="btn btn--primary" onClick={doExport}>
          JSONで書き出す
        </button>
        <button type="button" className="btn btn--outline" onClick={() => fileRef.current?.click()}>
          JSONを読み込む
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void onFile(f);
          }}
        />
      </div>
      {message && (
        <p className={`banner banner--${message.kind}`} role="status">
          {message.text}
        </p>
      )}
      <hr />
      <button
        type="button"
        className="btn btn--ghost btn--danger btn--sm"
        onClick={() => {
          if (window.confirm('すべてのデータを削除して初期状態に戻しますか？この操作は取り消せません。')) {
            replace(createDefaultData());
            setMessage({ kind: 'ok', text: '初期状態に戻しました。' });
          }
        }}
      >
        すべてのデータを初期化
      </button>
    </Panel>
  );
}

const THEME_OPTIONS: [ThemePref, string][] = [
  ['system', '端末に合わせる'],
  ['light', 'ライト'],
  ['dark', 'ダーク'],
];

export function SettingsScreen({
  onOpenRegulationSettings,
  themePref,
  onThemeChange,
}: {
  onOpenRegulationSettings: () => void;
  themePref: ThemePref;
  onThemeChange: (p: ThemePref) => void;
}) {
  const { data } = useAppData();
  return (
    <div className="screen">
      <header className="lab-header">
        <div className="lab-title">
          <span className="lab-kicker">SETTINGS</span>
          <h1>設定</h1>
        </div>
      </header>
      <div className="settings-grid">
        <Panel title="表示">
          <div className="field">
            <span className="label">テーマ</span>
            <div className="segmented" role="radiogroup" aria-label="テーマ">
              {THEME_OPTIONS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={themePref === id}
                  className={`segment${themePref === id ? ' is-active' : ''}`}
                  onClick={() => onThemeChange(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="hint">この設定は端末ごとに保存されます（バックアップには含まれません）。</p>
          </div>
        </Panel>
        <Panel title="レギュレーション">
          <p className="note">
            規定値のセット（{data.regulationSets.map((s) => s.name).join('、')}）を編集します。初期値はタミヤの公認競技会規則を参考にしています。規則は改定されることがあるので、大会の前に最新の規則を確認してください。
          </p>
          <button type="button" className="btn btn--outline" onClick={onOpenRegulationSettings}>
            レギュレーション設定を開く
          </button>
        </Panel>
        <BackupSection />
      </div>
    </div>
  );
}
