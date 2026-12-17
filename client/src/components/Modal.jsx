import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

let openCount = 0;

export default function Modal({ open, onClose, title, children, width = 560, className = '', headerExtra }) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    openCount += 1;
    document.body.classList.add('modal-open');
    const previouslyFocused = document.activeElement;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeRef.current?.();
      }
    };
    const node = dialogRef.current;
    node?.addEventListener('keydown', onKey);
    // Focus the dialog so Escape works immediately.
    requestAnimationFrame(() => {
      if (node && !node.contains(document.activeElement)) node.focus();
    });
    return () => {
      node?.removeEventListener('keydown', onKey);
      openCount -= 1;
      if (openCount <= 0) {
        openCount = 0;
        document.body.classList.remove('modal-open');
      }
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        className={`modal ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        tabIndex={-1}
        style={{ maxWidth: width }}
      >
        {title !== undefined && (
          <header className="modal-header">
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={20} />
            </button>
            <h2>{title}</h2>
            {headerExtra}
          </header>
        )}
        {children}
      </div>
    </div>,
    document.body,
  );
}
