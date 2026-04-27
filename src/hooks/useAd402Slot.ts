'use client';

import { useState, useEffect, useCallback } from 'react';
import { AdData, QueueInfo, Ad402Error, UseAd402SlotReturn, Ad402SlotConfig } from '../types';
import { useAd402Context } from '../components/Ad402Provider';
import { retryAsync } from '../utils';

export const useAd402Slot = (
  slotId: string,
  options?: Partial<Ad402SlotConfig>
): UseAd402SlotReturn => {
  const { config, apiBaseUrl } = useAd402Context();
  const [adData, setAdData] = useState<AdData | null>(null);
  const [queueInfo, setQueueInfo] = useState<QueueInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Ad402Error | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const controller = new AbortController();

      const response = await retryAsync(
        async () => {
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            throw Object.assign(new Error('NETWORK_OFFLINE'), { type: 'NETWORK_ERROR' });
          }
          const res = await fetch(`${apiBaseUrl}/api/ads/${slotId}`, {
            signal: controller.signal,
          });
          if (!res.ok) {
            throw Object.assign(new Error(`Failed to fetch ad data: ${res.status}`), {
              status: res.status,
            });
          }
          return res;
        },
        { retries: 3, delay: 500, factor: 2, signal: controller.signal }
      );

      const data: AdData = await response.json();
      setAdData(data);

      try {
        const queueRes = await fetch(`${apiBaseUrl}/api/queue-info/${slotId}`);
        if (queueRes.ok) {
          setQueueInfo(await queueRes.json());
        }
      } catch {
        // Queue info is non-critical, ignore errors
      }
    } catch (err) {
      const isNetworkOffline = err instanceof Error && err.message === 'NETWORK_OFFLINE';
      setError({
        type: isNetworkOffline ? 'NETWORK_ERROR' : 'API_ERROR',
        code: 'FETCH_ERROR',
        message: isNetworkOffline
          ? 'No internet connection'
          : err instanceof Error
          ? err.message
          : 'Failed to fetch ad data',
        originalError: err,
      });
    } finally {
      setIsLoading(false);
    }
  }, [apiBaseUrl, slotId]);

  const purchase = useCallback(
    async (bidAmount?: string) => {
      const price = bidAmount ?? options?.price ?? '0.10';
      const size = options?.size ?? 'banner';
      const category = options?.category ?? 'general';
      const durations = options?.durations ?? ['30m', '1h', '6h', '24h'];

      const params = new URLSearchParams({
        slotId,
        price,
        size,
        category,
        durations: durations.join(','),
        websiteId: config.websiteId,
        walletAddress: config.walletAddress,
      });

      if (typeof window !== 'undefined') {
        window.open(`${apiBaseUrl}/checkout?${params.toString()}`, '_blank');
      }
    },
    [apiBaseUrl, slotId, options, config]
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { adData, queueInfo, isLoading, error, refresh, purchase };
};
