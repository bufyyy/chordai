import { useEffect, useRef } from 'react';

/**
 * While `isOpen`: moves focus into the dialog (attach the returned ref to an
 * element with tabIndex={-1}) and stops the page behind it from scrolling.
 * On close, focus returns to whatever opened the dialog.
 */
export default function useModal(isOpen) {
  const ref = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const opener = document.activeElement;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      opener?.focus?.();
    };
  }, [isOpen]);

  return ref;
}
