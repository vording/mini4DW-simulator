import { Icon } from './Icon';

interface Props {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  label: string;
}

/** 数量を素早く増減する ＋/− ボタン */
export function Stepper({ value, onChange, min = 0, label }: Props) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button
        type="button"
        className="stepper-btn"
        onClick={() => onChange(value - 1)}
        disabled={value <= min}
        aria-label={`${label}を減らす`}
      >
        <Icon name="remove" />
      </button>
      <span className="stepper-value" aria-live="polite">
        {value}
      </span>
      <button type="button" className="stepper-btn" onClick={() => onChange(value + 1)} aria-label={`${label}を増やす`}>
        <Icon name="add" />
      </button>
    </div>
  );
}
