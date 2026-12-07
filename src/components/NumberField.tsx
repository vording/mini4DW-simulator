import { useId } from 'react';
import { parseNumberInput, type ParseOptions } from '../logic/validation';

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  unit?: string;
  placeholder?: string;
  options?: ParseOptions;
  /** 外部で検証済みのエラーを出す場合 */
  error?: string;
  compact?: boolean;
}

export function NumberField({ label, value, onChange, unit, placeholder, options, error, compact }: Props) {
  const id = useId();
  const parsed = parseNumberInput(value, options);
  const err = error ?? parsed.error;
  return (
    <div className={`field${compact ? ' field--compact' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className={`input-unit${err ? ' has-error' : ''}`}>
        <input
          id={id}
          type="text"
          inputMode={(options?.min ?? 0) < 0 ? 'text' : options?.integer ? 'numeric' : 'decimal'}
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!err}
          aria-describedby={err ? `${id}-err` : undefined}
        />
        {unit && <span className="unit">{unit}</span>}
      </div>
      {err && (
        <p className="field-error" id={`${id}-err`} role="alert">
          {err}
        </p>
      )}
    </div>
  );
}
