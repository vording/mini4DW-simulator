import { useState } from 'react';
import { Icon } from '../../components/Icon';

interface Props {
  title: string;
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
  /** ワンタップで追加できる候補 */
  suggestions?: string[];
}

export function StringListEditor({ title, items, onChange, placeholder, suggestions = [] }: Props) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const restSuggestions = suggestions.filter((s) => !items.includes(s));

  const add = (value: string) => {
    const v = value.trim();
    if (v === '') return setError('名前を入力してください');
    if (items.includes(v)) return setError('すでに登録されています');
    onChange([...items, v]);
    setInput('');
    setError(null);
  };

  return (
    <fieldset className="list-editor">
      <legend>{title}</legend>
      {items.length === 0 ? (
        <p className="empty">登録されていません（すべてNGになります）</p>
      ) : (
        <ul className="tag-list">
          {items.map((item) => (
            <li key={item} className="tag">
              <span>{item}</span>
              <button
                type="button"
                className="tag-remove"
                aria-label={`${item}を削除`}
                onClick={() => onChange(items.filter((x) => x !== item))}
              >
                <Icon name="close" size="1.1em" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="inline-add">
        <div className="field field--compact">
          <input
            type="text"
            value={input}
            placeholder={placeholder}
            aria-label={`${title}に追加`}
            onChange={(e) => {
              setInput(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                add(input);
              }
            }}
          />
          {error && <p className="field-error">{error}</p>}
        </div>
        <button type="button" className="btn btn--outline" onClick={() => add(input)}>
          追加
        </button>
      </div>
      {restSuggestions.length > 0 && (
        <div className="chips">
          <span className="chips-label">候補：</span>
          {restSuggestions.map((s) => (
            <button key={s} type="button" className="chip" onClick={() => add(s)}>
              <Icon name="add" size="1em" />
              {s}
            </button>
          ))}
        </div>
      )}
    </fieldset>
  );
}
