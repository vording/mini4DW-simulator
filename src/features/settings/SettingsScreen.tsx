import { useRef, useState } from 'react';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useAppData } from '../../storage/AppDataContext';
import { exportData, exportFileName, importData } from '../../logic/backup';
import { createDefaultData } from '../../storage/defaults';
import { GearRatioPresetEditor, MotorPresetEditor } from './PresetEditors';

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
    const summary = `パーツ ${d.parts.length}件・モーター ${d.motors.length}件・レギュレーション ${d.regulationSets.length}件`;
    if (!window.confirm(`現在のデータをすべて上書きします。よろしいですか？\n（${summary}）`)) return;
    replace(d);
    setMessage({ kind: 'ok', text: `読み込みました（${summary}）。` });
  };

  return (
    <section className="card">
      <h2 className="card-title">データのバックアップ</h2>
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
    </section>
  );
}

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="screen">
      <ScreenHeader title="設定" onBack={onBack} />
      <div className="settings-grid">
        <MotorPresetEditor />
        <GearRatioPresetEditor />
        <BackupSection />
      </div>
    </div>
  );
}
