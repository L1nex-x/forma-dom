import { X } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  /** Убирает верхний padding скролл-тела, чтобы sticky-вкладки прилипали вплотную (0px) без зазора */
  flushTop?: boolean;
  children: ReactNode | (() => ReactNode);
}

let cachedSupportsDisplayTransition: boolean | undefined;
function canTransitionDisplay(): boolean {
  if (cachedSupportsDisplayTransition !== undefined) return cachedSupportsDisplayTransition;
  if (
    typeof window === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  void getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedSupportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedSupportsDisplayTransition;
}

function supportsTopLayerExit(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.CSS?.supports?.('overlay', 'auto')) &&
    canTransitionDisplay()
  );
}

/**
 * Нативная шторка Bottom Sheet v3.5 на базе <dialog>:
 * — плавный iOS-подобный выезд снизу и асимметрично-быстрый, но плавный уход при закрытии;
 * — сохраняет children в DOM до окончания exit-анимации (0 резких исчезновений!);
 * — при закрытом состоянии не держит тяжёлое дерево в DOM.
 */
export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  flushTop = false,
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const unmountTimerRef = useRef<number | null>(null);
  const titleId = useId();

  const [mounted, setMounted] = useState(open);

  const clearUnmountTimer = useCallback(() => {
    if (unmountTimerRef.current !== null) {
      window.clearTimeout(unmountTimerRef.current);
      unmountTimerRef.current = null;
    }
  }, []);

  const scheduleUnmount = useCallback(() => {
    clearUnmountTimer();
    const isCalm = document.documentElement.dataset.motion === 'calm';
    unmountTimerRef.current = window.setTimeout(
      () => {
        unmountTimerRef.current = null;
        setMounted(false);
      },
      isCalm ? 130 : 230,
    );
  }, [clearUnmountTimer]);

  const requestClose = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog?.open) return;

    if (supportsTopLayerExit()) {
      dialog.close();
      scheduleUnmount();
      return;
    }

    if (dialog.hasAttribute('data-closing')) return;
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length === 0) {
      dialog.removeAttribute('data-closing');
      dialog.close();
      setMounted(false);
      return;
    }
    void Promise.race([
      Promise.allSettled(animations.map((a) => a.finished)),
      new Promise((r) => window.setTimeout(r, 320)),
    ]).then(() => {
      if (!dialog.hasAttribute('data-closing')) return;
      dialog.removeAttribute('data-closing');
      if (dialog.open) dialog.close();
      setMounted(false);
    });
  }, [scheduleUnmount]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      clearUnmountTimer();
      setMounted(true);
      if (!dialog.open) {
        dialog.removeAttribute('data-closing');
        dialog.showModal();
        if (bodyRef.current) bodyRef.current.scrollTop = 0;
      }
    } else if (dialog.open) {
      requestClose();
    } else if (mounted) {
      scheduleUnmount();
    }
  }, [open, mounted, clearUnmountTimer, requestClose, scheduleUnmount]);

  useEffect(() => {
    return () => clearUnmountTimer();
  }, [clearUnmountTimer]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.removeAttribute('data-closing');
      dialog.returnValue = '';
      scheduleUnmount();
      onClose();
    };

    const handleCancel = (event: Event) => {
      if (!supportsTopLayerExit()) {
        event.preventDefault();
        requestClose();
      }
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);

    if ('closedBy' in HTMLDialogElement.prototype) {
      return () => {
        dialog.removeEventListener('close', handleClose);
        dialog.removeEventListener('cancel', handleCancel);
      };
    }

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        requestClose();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [onClose, requestClose, scheduleUnmount]);

  return (
    <dialog
      ref={dialogRef}
      className="app-sheet"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      {/* Ручка Bottom Sheet */}
      <div className="flex shrink-0 justify-center pt-2.5 pb-1" aria-hidden="true">
        <span className="h-1 w-10 rounded-full bg-line-strong" />
      </div>

      {/* Шапка шторки */}
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 pt-1.5 pb-3.5">
        <div className="min-w-0 flex-1">
          <h1
            id={titleId}
            className="font-display text-[22px] leading-tight font-bold tracking-[-0.01em] text-ink uppercase"
          >
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-1 text-[12.5px] leading-snug text-ink-muted">{subtitle}</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={requestClose}
          aria-label="Закрыть"
          className="btn-outline flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-muted hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Скроллируемое тело — остаётся в DOM до конца exit-анимации */}
      <div
        ref={bodyRef}
        className={`safe-bottom-sheet overflow-y-auto px-5 ${flushTop ? 'pt-0' : 'pt-4'}`}
      >
        {mounted ? (typeof children === 'function' ? children() : children) : null}
      </div>
    </dialog>
  );
}
