import { Ban, Plus, RotateCcw, X } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';

interface DislikesEditorProps {
  compact?: boolean;
}

export function DislikesEditor({ compact = false }: DislikesEditorProps) {
  const { state, addDislikedFood, removeDislikedFood, resetDislikedFoods } = useApp();
  const [input, setInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = input.trim();
    if (!cleaned) return;
    for (const part of cleaned.split(',')) {
      if (part.trim()) addDislikedFood(part.trim());
    }
    setInput('');
  };

  return (
    <div className={compact ? 'space-y-2.5' : 'card-contain space-y-3 pt-2'}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Ban className="h-4 w-4 shrink-0 text-terracotta" />
          <h3 className="text-xs font-extrabold text-ink">Нелюбимые продукты</h3>
        </div>
        <button
          type="button"
          onClick={resetDislikedFoods}
          className="flex shrink-0 items-center gap-1 rounded-full bg-surface-raised px-2.5 py-1 text-[11px] font-bold text-ink-muted hover:text-ink"
          title="Вернуть базовый список"
        >
          <RotateCcw className="h-3 w-3" />
          Сброс
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {state.dislikedFoods.map((food) => (
          <span
            key={food}
            className="inline-flex items-center gap-1 rounded-full bg-terracotta-soft px-2.5 py-1 text-xs font-semibold text-ink"
          >
            <span>{food}</span>
            <button
              type="button"
              onClick={() => removeDislikedFood(food)}
              className="flex h-4 w-4 items-center justify-center rounded-full text-ink-muted hover:text-terracotta"
              aria-label={`Удалить ${food}`}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {state.dislikedFoods.length === 0 && <span className="text-xs text-ink-subtle">Пусто</span>}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-1.5">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="лук, грибы, яйца..."
          className="min-h-10 min-w-0 flex-1 rounded-xl bg-surface px-3 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
        />
        <button
          type="submit"
          className="btn-primary flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-accent px-3 text-xs font-extrabold text-accent-on"
        >
          <Plus className="h-3.5 w-3.5" />
          Добавить
        </button>
      </form>
    </div>
  );
}
