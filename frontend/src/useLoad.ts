import { useCallback, useEffect, useState } from "react";

export type LoadState<T> =
  | { status: "loading" }
  | { status: "error" }
  | { status: "success"; data: T };

export type Load<T> = LoadState<T> & {
  /** Loads again from scratch: the old data is dropped and the state is "loading". */
  retry: () => void;
  /** Loads again and keeps showing the old data until the answer comes. */
  refresh: () => void;
  /** A refresh is in flight. */
  refreshing: boolean;
};

/**
 * Runs `load` on mount, on `retry()` and on `refresh()`. Any rejection is a load error: the
 * screens do not tell network failures, 5xx and unexpected responses apart. `load` must be a
 * stable function.
 */
export function useLoad<T>(load: () => Promise<T>): Load<T> {
  const [state, setState] = useState<LoadState<T>>({ status: "loading" });
  const [request, setRequest] = useState({ attempt: 0, keepData: false });
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let active = true;
    if (request.keepData) setRefreshing(true);
    else setState({ status: "loading" });
    load().then(
      (data) => {
        if (!active) return;
        setState({ status: "success", data });
        setRefreshing(false);
      },
      () => {
        if (!active) return;
        setState({ status: "error" });
        setRefreshing(false);
      },
    );
    return () => {
      active = false;
    };
  }, [load, request]);

  const retry = useCallback(
    () => setRequest(({ attempt }) => ({ attempt: attempt + 1, keepData: false })),
    [],
  );
  const refresh = useCallback(
    () => setRequest(({ attempt }) => ({ attempt: attempt + 1, keepData: true })),
    [],
  );

  return { ...state, retry, refresh, refreshing };
}
