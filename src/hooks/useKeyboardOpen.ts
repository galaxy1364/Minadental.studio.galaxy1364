import { useEffect, useState } from 'react';

const TEXT_INPUT_TYPES = new Set([
  'text',
  'search',
  'tel',
  'email',
  'number',
  'password',
  'url',
]);

function isTextEditableElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') {
    const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
    return TEXT_INPUT_TYPES.has(type);
  }
  return el.isContentEditable;
}

/**
 * Tracks whether a mobile soft keyboard is likely open using visualViewport shrink
 * plus active text-input focus tracking on narrow touch screens.
 */
export function useKeyboardOpen(): boolean {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const baselineHeight = window.visualViewport?.height || window.innerHeight;
    let isInputFocused = isTextEditableElement(document.activeElement);

    const evaluate = () => {
      const vv = window.visualViewport;
      const isNarrow = window.innerWidth < 900;
      const viewportShrunk = vv
        ? vv.height < Math.max(window.innerHeight, baselineHeight) - 130
        : false;
      setIsOpen(viewportShrunk || (isNarrow && isInputFocused));
    };

    const onFocusIn = (e: FocusEvent) => {
      if (isTextEditableElement(e.target)) {
        isInputFocused = true;
        evaluate();
      }
    };

    const onFocusOut = () => {
      // Wait one frame in case focus moves directly from one input to another
      setTimeout(() => {
        isInputFocused = isTextEditableElement(document.activeElement);
        evaluate();
      }, 60);
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    window.visualViewport?.addEventListener('resize', evaluate);
    window.addEventListener('resize', evaluate);

    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      window.visualViewport?.removeEventListener('resize', evaluate);
      window.removeEventListener('resize', evaluate);
    };
  }, []);

  return isOpen;
}
