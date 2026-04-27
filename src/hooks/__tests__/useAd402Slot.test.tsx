import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useAd402Slot } from '../useAd402Slot';
import { Ad402Provider } from '../../components/Ad402Provider';
import * as utils from '../../utils';

jest.mock('../../utils', () => ({
  ...jest.requireActual('../../utils'),
  retryAsync: jest.fn(),
}));

const mockConfig = {
  websiteId: 'test-site',
  walletAddress: 'GBVZQRLAIHEZKREIZPNVEKEWJTAQVFVJBSXZJV3BRVVHLKLQQ3XL4NEL',
  apiBaseUrl: 'https://test.ad402.io',
};

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <Ad402Provider config={mockConfig}>{children}</Ad402Provider>
);

const mockAdResponse = { hasAd: false };
const mockQueueResponse = { slotId: 'slot-1', position: 0, totalInQueue: 0, isAvailable: true };

beforeEach(() => {
  jest.clearAllMocks();
  (globalThis as any).fetch = jest.fn((url: string) => {
    if (url.includes('/api/queue-info/')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockQueueResponse),
      } as Response);
    }
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve(mockAdResponse),
    } as Response);
  });
});

describe('useAd402Slot', () => {
  it('starts in loading state', () => {
    (utils.retryAsync as jest.Mock).mockImplementation(() => new Promise(() => {}));

    const { result } = renderHook(() => useAd402Slot('slot-1'), { wrapper });

    expect(result.current.isLoading).toBe(true);
    expect(result.current.adData).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it('resolves ad data on success', async () => {
    const adData = { hasAd: true, contentUrl: 'https://example.com/ad.png' };
    (utils.retryAsync as jest.Mock).mockResolvedValue({
      json: () => Promise.resolve(adData),
    });

    const { result } = renderHook(() => useAd402Slot('slot-1'), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.adData).toEqual(adData);
    expect(result.current.error).toBeNull();
  });

  it('sets error on API failure', async () => {
    (utils.retryAsync as jest.Mock).mockRejectedValue(new Error('Server error'));

    const { result } = renderHook(() => useAd402Slot('slot-1'), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).not.toBeNull();
    expect(result.current.error?.type).toBe('API_ERROR');
    expect(result.current.error?.message).toBe('Server error');
    expect(result.current.adData).toBeNull();
  });

  it('sets NETWORK_ERROR type when offline', async () => {
    (utils.retryAsync as jest.Mock).mockRejectedValue(new Error('NETWORK_OFFLINE'));

    const { result } = renderHook(() => useAd402Slot('slot-1'), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error?.type).toBe('NETWORK_ERROR');
    expect(result.current.error?.message).toBe('No internet connection');
  });

  it('fetches queue info alongside ad data', async () => {
    (utils.retryAsync as jest.Mock).mockResolvedValue({
      json: () => Promise.resolve(mockAdResponse),
    });

    const { result } = renderHook(() => useAd402Slot('slot-1'), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.queueInfo).toEqual(mockQueueResponse);
  });

  it('refresh re-fetches data', async () => {
    (utils.retryAsync as jest.Mock).mockResolvedValue({
      json: () => Promise.resolve(mockAdResponse),
    });

    const { result } = renderHook(() => useAd402Slot('slot-1'), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.refresh();
    });

    expect(utils.retryAsync).toHaveBeenCalledTimes(2);
  });

  it('purchase opens checkout URL', async () => {
    (utils.retryAsync as jest.Mock).mockResolvedValue({
      json: () => Promise.resolve(mockAdResponse),
    });

    const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);

    const { result } = renderHook(
      () => useAd402Slot('slot-1', { price: '0.25', size: 'banner' }),
      { wrapper }
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.purchase();
    });

    expect(openSpy).toHaveBeenCalledTimes(1);
    const calledUrl = openSpy.mock.calls[0][0] as string;
    expect(calledUrl).toContain('slotId=slot-1');
    expect(calledUrl).toContain('price=0.25');
    expect(calledUrl).toContain(`websiteId=${mockConfig.websiteId}`);

    openSpy.mockRestore();
  });

  it('purchase uses bidAmount when provided', async () => {
    (utils.retryAsync as jest.Mock).mockResolvedValue({
      json: () => Promise.resolve(mockAdResponse),
    });

    const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);

    const { result } = renderHook(() => useAd402Slot('slot-1'), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.purchase('1.50');
    });

    const calledUrl = openSpy.mock.calls[0][0] as string;
    expect(calledUrl).toContain('price=1.50');

    openSpy.mockRestore();
  });
});
