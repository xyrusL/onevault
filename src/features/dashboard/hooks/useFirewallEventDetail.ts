import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../shared/services/api-client.service';
import { dashboardService } from '../services/dashboard.service';
import type { CloudflareFirewallEventDetail } from '../types/dashboard.types';

const FW_EVENT_QUERY_PARAM = 'fwEvent';

export function readFirewallEventIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const q = params.get(FW_EVENT_QUERY_PARAM);
    if (q && q.trim()) return q.trim();
    if (window.location.hash.startsWith(`#${FW_EVENT_QUERY_PARAM}=`)) {
      const h = decodeURIComponent(
        window.location.hash.slice(`#${FW_EVENT_QUERY_PARAM}=`.length)
      ).trim();
      return h || null;
    }
    return null;
  } catch {
    return null;
  }
}

export interface UseFirewallEventDetailResult {
  selectedEventId: string | null;
  detail: CloudflareFirewallEventDetail | null;
  loading: boolean;
  error: string | null;
  notFound: boolean;
  openEvent: (id: string) => void;
  navigateToEvent: (id: string) => void;
  closeEvent: () => void;
  retry: () => void;
}

export function useFirewallEventDetail(): UseFirewallEventDetailResult {
  const [selectedEventId, setSelectedEventId] = useState<string | null>(() =>
    readFirewallEventIdFromUrl()
  );
  const [detail, setDetail] = useState<CloudflareFirewallEventDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(readFirewallEventIdFromUrl())
  );
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const activeRequestIdRef = useRef(0);

  useEffect(() => {
    const handlePopState = () => {
      setSelectedEventId(readFirewallEventIdFromUrl());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!selectedEventId) {
      setDetail(null);
      setLoading(false);
      setError(null);
      setNotFound(false);
      return;
    }

    const reqId = ++activeRequestIdRef.current;
    setLoading(true);
    setError(null);
    setNotFound(false);

    dashboardService
      .getFirewallEventDetail(selectedEventId)
      .then((res) => {
        if (activeRequestIdRef.current !== reqId) return;
        setDetail(res);
        setLoading(false);
      })
      .catch((err) => {
        if (activeRequestIdRef.current !== reqId) return;
        setDetail(null);
        setLoading(false);
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
          setError('Event no longer available');
        } else {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load firewall event details.'
          );
        }
      });
  }, [selectedEventId, reloadNonce]);

  const openEvent = useCallback((id: string) => {
    setSelectedEventId(id);
  }, []);

  const navigateToEvent = useCallback((id: string) => {
    setSelectedEventId(id);
  }, []);

  const closeEvent = useCallback(() => {
    setSelectedEventId(null);
  }, []);

  const retry = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  return {
    selectedEventId,
    detail,
    loading,
    error,
    notFound,
    openEvent,
    navigateToEvent,
    closeEvent,
    retry,
  };
}
