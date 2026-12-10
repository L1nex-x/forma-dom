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
    // Поддерживаем ввод сразу через запятую
    for (const part of cleaned.split(',')) {
      if (part.trim()) addDislikedFood(part.trim());
    }
    setInput('');
  };

  return (
    <div
      className={
        compact
          ? 'space-y-2.5'
          : 'card-contain card-pad space-y-3 rounded-2xl border border-line bg-surface'
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Ban className="h-4 w-4 shrink-0 text-terracotta" />
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-ink">Нелюбимые продукты</h3>
            <p className="text-[11px] leading-snug text-ink-subtle">
              Автоматически скрываются или помечаются в подборе и рецептах
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={resetDislikedFoods}
          className="flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface-raised px-2 py-1 text-[11px] font-medium text-ink-muted hover:text-ink"
          title="Вернуть базовый список"
        >
          <RotateCcw className="h-3 w-3" />
          Сброс
        </button>
      </div>

      {/* Текущие теги */}
      <div className="flex flex-wrap gap-1.5">
        {state.dislikedFoods.map((food) => (
          <span
            key={food}
            className="inline-flex items-center gap-1 rounded-lg border border-terracotta/35 bg-terracotta-soft px-2.5 py-1 text-xs font-medium text-ink"
          >
            <span>{food}</span>
            <button
              type="button"
              onClick={() => removeDislikedFood(food)}
              className="flex h-4 w-4 items-center justify-center rounded text-ink-muted hover:text-terracotta"
              aria-label={`Удалить ${food} из нелюбимых`}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {state.dislikedFoods.length === 0 && (
          <span className="text-xs text-ink-subtle">Список пуст — показываются все блюда.</span>
        )}
      </div>

      {/* Добавление нового */}
      <form onSubmit={handleSubmit} className="flex gap-1.5">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Добавить продукт (например: лук, грибы, яйца)..."
          className="min-h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface-raised px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
        />
        <button
          type="submit"
          className="flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-accent px-3 text-xs font-bold text-accent-on active:scale-[0.97]"
        >
          <Plus className="h-3.5 w-3.5" />
          Добавить
        </button>
      </form>
    </div>
  );
}
