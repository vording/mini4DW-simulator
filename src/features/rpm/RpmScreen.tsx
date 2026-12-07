import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { NumberField } from '../../components/NumberField';
import { useAnimatedNumber } from '../../components/useAnimatedNumber';
import { useAppData } from '../../storage/AppDataContext';
import { averageSpectra, findPeak, multiplierFromKnownRpm, rpmFromFrequency, searchRange, type PeakResult } from '../../logic/rpm';
import { NOMINAL_VOLTAGE } from '../../logic/accel';
import { specValue } from '../../logic/parts';
import { parseNumberInput } from '../../logic/validation';
import { newId } from '../../logic/id';

const FFT_SIZE = 16384;
const MULTIPLIER_PRESETS = [1, 2, 3, 6];

type Phase = 'idle' | 'starting' | 'recording' | 'done' | 'error';

interface Analysis {
  peak: PeakResult | null;
  sampleRate: number;
  power: Float64Array;
}

function drawSpectrum(
  canvas: HTMLCanvasElement,
  power: ArrayLike<number>,
  sampleRate: number,
  range: { minHz: number; maxHz: number },
  peakHz: number | null,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== w * dpr) {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const binHz = sampleRate / FFT_SIZE;
  const lo = Math.floor(range.minHz / binHz);
  const hi = Math.min(power.length - 1, Math.ceil(range.maxHz / binHz));
  let maxDb = -Infinity;
  const db: number[] = [];
  for (let i = lo; i <= hi; i++) {
    const v = 10 * Math.log10(Math.max(power[i], 1e-14));
    db.push(v);
    if (v > maxDb) maxDb = v;
  }
  const minDb = maxDb - 60;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(34,211,238,0.9)');
  grad.addColorStop(1, 'rgba(59,130,246,0.05)');
  ctx.beginPath();
  ctx.moveTo(0, h);
  db.forEach((v, i) => {
    const x = (i / (db.length - 1)) * w;
    const y = h - Math.max(0, (v - minDb) / (maxDb - minDb)) * (h - 8);
    ctx.lineTo(x, y);
  });
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#67e8f9';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (peakHz !== null) {
    const x = ((peakHz - lo * binHz) / ((hi - lo) * binHz)) * w;
    ctx.strokeStyle = '#facc15';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

export function RpmScreen() {
  const { data, update } = useAppData();
  const { multiplier, durationSec } = data.rpmSettings;
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [livePeak, setLivePeak] = useState<number | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [motorId, setMotorId] = useState<string>('');
  const [batteryId, setBatteryId] = useState<string>('');
  const [memo, setMemo] = useState('');
  const [knownRpm, setKnownRpm] = useState('');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stopRef = useRef<() => void>(() => {});

  const motors = data.parts.filter((p) => p.category === 'モーター');
  const batteries = data.parts.filter((p) => p.category === '電池');
  const range = searchRange(multiplier);

  useEffect(() => () => stopRef.current(), []);

  const start = async () => {
    setError(null);
    setSavedMsg(null);
    setAnalysis(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhase('error');
      setError('このブラウザではマイクを使えません（https で開いているか確認してください）。');
      return;
    }
    setPhase('starting');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch (e) {
      setPhase('error');
      setError(
        (e as Error).name === 'NotAllowedError'
          ? 'マイクの使用が許可されませんでした。ブラウザの設定でマイクを許可してください。'
          : `マイクを開始できませんでした（${(e as Error).message}）。`,
      );
      return;
    }
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = FFT_SIZE;
    analyser.smoothingTimeConstant = 0;
    src.connect(analyser);
    const frames: Float32Array[] = [];
    const startAt = performance.now();
    let raf = 0;
    let stopped = false;

    const stop = () => {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
    };
    stopRef.current = stop;
    setPhase('recording');

    const finish = () => {
      stop();
      const power = averageSpectra(frames);
      const peak = findPeak(power, ctx.sampleRate, FFT_SIZE, range.minHz, range.maxHz);
      setAnalysis({ peak, sampleRate: ctx.sampleRate, power });
      if (canvasRef.current) drawSpectrum(canvasRef.current, power, ctx.sampleRate, range, peak?.frequencyHz ?? null);
      setPhase('done');
    };

    const tick = () => {
      const buf = new Float32Array(analyser.frequencyBinCount);
      analyser.getFloatFrequencyData(buf);
      frames.push(buf);
      const elapsed = (performance.now() - startAt) / 1000;
      setProgress(Math.min(1, elapsed / durationSec));
      // 直近のフレームでライブ表示
      if (frames.length % 4 === 0) {
        const recent = averageSpectra(frames.slice(-12));
        const p = findPeak(recent, ctx.sampleRate, FFT_SIZE, range.minHz, range.maxHz);
        setLivePeak(p ? p.frequencyHz : null);
        if (canvasRef.current) drawSpectrum(canvasRef.current, recent, ctx.sampleRate, range, p?.frequencyHz ?? null);
      }
      if (elapsed >= durationSec) finish();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };

  const cancel = () => {
    stopRef.current();
    setPhase('idle');
  };

  const freq = analysis?.peak?.frequencyHz ?? null;
  const rpm = freq !== null ? rpmFromFrequency(freq, multiplier) : null;
  const liveRpm = phase === 'recording' && livePeak !== null ? rpmFromFrequency(livePeak, multiplier) : null;
  const shown = useAnimatedNumber(liveRpm ?? rpm, 250);
  const battery = batteries.find((b) => b.id === batteryId);
  const voltage = battery ? specValue(battery.spec, 'voltage') : null;
  const rpmAt3V = rpm !== null && voltage ? (rpm * NOMINAL_VOLTAGE) / voltage : rpm;

  const save = (applyToPart: boolean) => {
    if (rpm === null || freq === null) return;
    const motor = motors.find((m) => m.id === motorId);
    update((d) => ({
      ...d,
      rpmMeasurements: [
        {
          id: newId(),
          partId: motor?.id ?? null,
          label: motor?.name ?? '（モーター未指定）',
          frequencyHz: Math.round(freq * 100) / 100,
          multiplier,
          rpm: Math.round(rpm),
          measuredAt: new Date().toISOString(),
          memo: [battery ? `電池: ${battery.name}` : '', memo.trim()].filter(Boolean).join(' / '),
        },
        ...d.rpmMeasurements,
      ],
      parts:
        applyToPart && motor && motor.spec.kind === 'motor'
          ? d.parts.map((p) =>
              p.id === motor.id && p.spec.kind === 'motor'
                ? { ...p, spec: { ...p.spec, rpm: Math.round(rpmAt3V!) }, updatedAt: new Date().toISOString() }
                : p,
            )
          : d.parts,
    }));
    setSavedMsg(applyToPart && motor ? `記録し、「${motor.name}」の回転数を ${Math.round(rpmAt3V!).toLocaleString('ja-JP')} rpm に更新しました。` : '記録しました。');
    setMemo('');
  };

  const setMultiplier = (m: number) => update((d) => ({ ...d, rpmSettings: { ...d.rpmSettings, multiplier: m } }));
  const known = parseNumberInput(knownRpm, { exclusiveMin: true });
  const calibrated = freq !== null && known.value !== null ? multiplierFromKnownRpm(freq, known.value) : null;

  return (
    <div className="screen">
      <header className="lab-header">
        <div className="lab-title">
          <span className="lab-kicker">RPM METER</span>
          <h1>回転数計測</h1>
        </div>
      </header>

      <div className="rpm-grid">
        <Panel title="計測" className="rpm-main">
          <div className={`rpm-gauge${phase === 'recording' ? ' is-live' : ''}`}>
            <svg viewBox="0 0 200 200" className="rpm-ring" aria-hidden>
              <circle cx="100" cy="100" r="90" className="rpm-track" />
              <circle
                cx="100"
                cy="100"
                r="90"
                className="rpm-progress"
                strokeDasharray={`${progress * 565.5} 565.5`}
                transform="rotate(-90 100 100)"
              />
              <g className="ring ring--2">
                <circle cx="100" cy="100" r="78" strokeDasharray="30 12 6 12" />
              </g>
            </svg>
            <div className="rpm-readout" aria-live="polite">
              <div className="rpm-value">{shown === null ? '—' : Math.round(shown).toLocaleString('ja-JP')}</div>
              <div className="rpm-unit">rpm</div>
              <div className="rpm-freq">
                {phase === 'recording'
                  ? livePeak !== null
                    ? `${livePeak.toFixed(1)} Hz`
                    : '音を探しています…'
                  : freq !== null
                    ? `${freq.toFixed(1)} Hz ÷ ${multiplier} × 60`
                    : ''}
              </div>
            </div>
          </div>

          <canvas ref={canvasRef} className="spectrum" aria-label="周波数スペクトル" />
          <div className="spectrum-axis">
            <span>{Math.round(range.minHz)} Hz</span>
            <span>周波数</span>
            <span>{Math.round(range.maxHz)} Hz</span>
          </div>

          <div className="row-gap row-wrap rpm-actions">
            {phase === 'recording' || phase === 'starting' ? (
              <button type="button" className="btn btn--outline btn--lg" onClick={cancel}>
                中止
              </button>
            ) : (
              <button type="button" className="btn btn--primary btn--lg btn--glow" onClick={() => void start()}>
                <Icon name="mic" filled /> {phase === 'done' ? 'もう一度計測' : `${durationSec}秒間 録音して計測`}
              </button>
            )}
          </div>

          {error && <p className="banner banner--error">{error}</p>}
          {phase === 'done' && analysis && !analysis.peak && (
            <p className="banner banner--error">はっきりした音のピークが見つかりませんでした。マイクを近づけて、静かな場所でもう一度試してください。</p>
          )}
          {phase === 'done' && analysis?.peak && (
            <p className="note">
              ピークの強さ {analysis.peak.prominenceDb.toFixed(0)} dB
              {analysis.peak.prominenceDb < 12 && '（弱めです。雑音の少ない環境で再計測すると安定します）'}
            </p>
          )}
        </Panel>

        <div className="rpm-side">
          {phase === 'done' && rpm !== null && (
            <Panel title="記録する">
              <div className="field">
                <label htmlFor="rpm-motor">モーター</label>
                <select id="rpm-motor" value={motorId} onChange={(e) => setMotorId(e.target.value)}>
                  <option value="">指定しない</option>
                  {motors.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="rpm-battery">計測に使った電池</label>
                <select id="rpm-battery" value={batteryId} onChange={(e) => setBatteryId(e.target.value)}>
                  <option value="">指定しない（補正なし）</option>
                  {batteries.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                {voltage && rpmAt3V !== null && (
                  <p className="hint">
                    {voltage}V で計測 → 3V 換算 {Math.round(rpmAt3V).toLocaleString('ja-JP')} rpm（パーツのスペックは 3V 基準）
                  </p>
                )}
              </div>
              <div className="field">
                <label htmlFor="rpm-memo">メモ</label>
                <input id="rpm-memo" type="text" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="例: 慣らし後" />
              </div>
              <div className="row-gap row-wrap">
                <button type="button" className="btn btn--primary" disabled={!motorId} onClick={() => save(true)}>
                  記録してモーターに反映
                </button>
                <button type="button" className="btn btn--outline" onClick={() => save(false)}>
                  記録だけする
                </button>
              </div>
              {savedMsg && <p className="banner banner--ok">{savedMsg}</p>}
            </Panel>
          )}

          <Panel title="計測の設定">
            <div className="field">
              <span className="label">倍率（1回転あたりの音の周期数）</span>
              <div className="segmented" role="radiogroup" aria-label="倍率">
                {MULTIPLIER_PRESETS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={multiplier === m}
                    className={`segment${multiplier === m ? ' is-active' : ''}`}
                    onClick={() => setMultiplier(m)}
                  >
                    ×{m}
                  </button>
                ))}
              </div>
              {!MULTIPLIER_PRESETS.includes(multiplier) && <p className="hint">現在の倍率：{multiplier.toFixed(3)}（校正値）</p>}
            </div>
            <div className="field">
              <span className="label">録音時間</span>
              <div className="segmented" role="radiogroup" aria-label="録音時間">
                {[2, 3, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={durationSec === s}
                    className={`segment${durationSec === s ? ' is-active' : ''}`}
                    onClick={() => update((d) => ({ ...d, rpmSettings: { ...d.rpmSettings, durationSec: s } }))}
                  >
                    {s}秒
                  </button>
                ))}
              </div>
            </div>
            {freq !== null && (
              <details className="add-box">
                <summary>回転数がわかっているモーターで校正する</summary>
                <p className="note">
                  回転数がわかっている（タコメーターで測った等）モーターを計測したあと、その回転数を入れると倍率を合わせます。
                </p>
                <div className="inline-add">
                  <NumberField label="実際の回転数" unit="rpm" value={knownRpm} onChange={setKnownRpm} options={{ exclusiveMin: true }} compact />
                  <button
                    type="button"
                    className="btn btn--outline"
                    disabled={calibrated === null}
                    onClick={() => calibrated !== null && setMultiplier(Math.round(calibrated * 1000) / 1000)}
                  >
                    倍率 {calibrated !== null ? calibrated.toFixed(2) : '—'} にする
                  </button>
                </div>
              </details>
            )}
            <details className="add-box">
              <summary>計測のコツ</summary>
              <ul className="tips">
                <li>タイヤを浮かせてモーターを回し、スマホのマイクをモーターの近くに置きます。</li>
                <li>周りが静かな場所で計測してください。話し声や音楽が入ると誤検出します。</li>
                <li>モーターの音は1回転につき複数回の周期を持つことがあります。値が実際の2倍・3倍になる場合は倍率を合わせてください。</li>
                <li>ギアを付けた状態だと、ギアの音を拾うことがあります。</li>
              </ul>
            </details>
          </Panel>

          <Panel title="記録">
            {data.rpmMeasurements.length === 0 ? (
              <p className="note">まだ記録がありません。</p>
            ) : (
              <ul className="history">
                {data.rpmMeasurements.map((m) => (
                  <li key={m.id}>
                    <div className="history-main">
                      <div className="history-title">{data.parts.find((p) => p.id === m.partId)?.name ?? m.label}</div>
                      <div className="muted small">
                        {new Date(m.measuredAt).toLocaleString('ja-JP')}・{m.frequencyHz}Hz ×{m.multiplier}
                        {m.memo && `・${m.memo}`}
                      </div>
                    </div>
                    <div className="history-rpm">{m.rpm.toLocaleString('ja-JP')}</div>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="記録を削除"
                      onClick={() =>
                        window.confirm('この記録を削除しますか？') &&
                        update((d) => ({ ...d, rpmMeasurements: d.rpmMeasurements.filter((x) => x.id !== m.id) }))
                      }
                    >
                      <Icon name="close" size="1.1em" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
