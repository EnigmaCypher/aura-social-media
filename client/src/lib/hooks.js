import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Cursor-based pagination. `fetchPage(cursor)` must resolve to { items, nextCursor }.
 * Changing `key` resets the list. Stale responses from an old key are ignored.
 */
export function usePaginated(fetchPage, key) {
  const [state, setState] = useState({ items: [], loading: true, hasMore: true, error: null, extra: null });
  const fetchRef = useRef(fetchPage);
  const cursorRef = useRef(null);
  const genRef = useRef(0);
  const busyRef = useRef(false);
  const doneRef = useRef(false);
  fetchRef.current = fetchPage;

  const loadMore = useCallback(async () => {
    if (busyRef.current || doneRef.current) return;
    const gen = genRef.current;
    busyRef.current = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetchRef.current(cursorRef.current);
      if (gen !== genRef.current) return;
      cursorRef.current = data.nextCursor ?? null;
      doneRef.current = data.nextCursor == null;
      setState((s) => {
        const seen = new Set(s.items.map((i) => i.id));
        const fresh = (data.items || []).filter((i) => !seen.has(i.id));
        return {
          items: [...s.items, ...fresh],
          loading: false,
          hasMore: !doneRef.current,
          error: null,
          extra: s.extra ?? data,
        };
      });
    } catch (err) {
      if (gen !== genRef.current) return;
      setState((s) => ({ ...s, loading: false, error: err.message || 'Something went wrong' }));
    } finally {
      if (gen === genRef.current) busyRef.current = false;
    }
  }, []);

  const reset = useCallback(() => {
    genRef.current += 1;
    cursorRef.current = null;
    busyRef.current = false;
    doneRef.current = false;
    setState({ items: [], loading: true, hasMore: true, error: null, extra: null });
    loadMore();
  }, [loadMore]);

  useEffect(() => {
    reset();
  }, [key, reset]);

  const setItems = useCallback((updater) => {
    setState((s) => ({ ...s, items: typeof updater === 'function' ? updater(s.items) : updater }));
  }, []);

  const retry = useCallback(() => {
    busyRef.current = false;
    loadMore();
  }, [loadMore]);

  return { ...state, loadMore, reset, setItems, retry };
}

/** Re-renders every `interval` ms so relative times stay fresh. */
export function useNow(interval = 60000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(id);
  }, [interval]);
  return now;
}

export function useDebounced(value, delay = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return v;
}

/** Grows a textarea with its content up to maxHeight. */
export function useAutosize(ref, value, maxHeight = 320) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [ref, value, maxHeight]);
}

export function useClickOutside(ref, onOutside, active = true) {
  const cb = useRef(onOutside);
  cb.current = onOutside;
  useEffect(() => {
    if (!active) return undefined;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) cb.current(e);
    };
    const onKey = (e) => e.key === 'Escape' && cb.current(e);
    document.addEventListener('pointerdown', handler);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', handler);
      document.removeEventListener('keydown', onKey);
    };
  }, [ref, active]);
}

/** Creates (and revokes) an object URL for a selected file. */
export function useObjectUrl(file) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return undefined;
    }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url;
}

const titleState = { base: 'Aura', count: 0 };
function applyTitle() {
  document.title = `${titleState.count ? `(${titleState.count > 99 ? '99+' : titleState.count}) ` : ''}${titleState.base}`;
}

/** Sets the unread prefix shown in the browser tab, e.g. "(3) Home · Aura". */
export function setTitleCount(count) {
  titleState.count = count;
  applyTitle();
}

export function useDocumentTitle(title) {
  useEffect(() => {
    titleState.base = title ? `${title} · Aura` : 'Aura';
    applyTitle();
  }, [title]);
}
