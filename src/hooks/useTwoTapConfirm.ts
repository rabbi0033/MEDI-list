import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Provides lightweight inline two-tap delete confirmation for mobile touch lists.
 * First tap arms the item ID for `timeoutMs`; a second tap within the window confirms.
 */
export function useTwoTapConfirm(timeoutMs = 3500) {
  const [armedId, setArmedId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const disarm = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setArmedId(null);
  }, []);

  const tap = useCallback(
    (id: string): boolean => {
      if (armedId === id) {
        disarm();
        return true;
      }
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      setArmedId(id);
      timerRef.current = window.setTimeout(() => {
        setArmedId(null);
        timerRef.current = null;
      }, timeoutMs);
      return false;
    },
    [armedId, disarm, timeoutMs],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return { armedId, tap, disarm };
}
