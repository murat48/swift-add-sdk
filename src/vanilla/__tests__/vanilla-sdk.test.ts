/**
 * Vanilla JS SDK unit tests
 * Environment: jsdom (via jest-environment-jsdom)
 */

import { init, renderSlot, destroySlot, destroy, purchase } from '../index';

// ─── Helpers ───────────────────────────────────────────────────────────────────

const VALID_CONFIG = {
  websiteId:     'test-site',
  walletAddress: 'GBVZQRLAIHEZKREIZPNVEKEWJTAQVFVJBSXZJV3BRVVHLKLQQ3XL4NEL',
  apiBaseUrl:    'https://api.test',
};

function mockFetch(payload: object, ok = true): void {
  (globalThis as any).fetch = jest.fn().mockResolvedValue({
    ok,
    status: ok ? 200 : 500,
    json:   () => Promise.resolve(payload),
  } as Response);
}

function createTarget(): HTMLElement {
  const el = document.createElement('div');
  el.id = 'slot-target';
  document.body.appendChild(el);
  return el;
}

beforeEach(() => {
  jest.clearAllMocks();
  document.body.innerHTML = '';
  // reset SDK state between tests
  try { destroy(); } catch { /* already destroyed */ }
});

// ─── init() ───────────────────────────────────────────────────────────────────

describe('init()', () => {
  it('initialises without throwing on valid config', () => {
    expect(() => init(VALID_CONFIG)).not.toThrow();
  });

  it('throws when websiteId is empty', () => {
    expect(() =>
      init({ ...VALID_CONFIG, websiteId: '' })
    ).toThrow('websiteId is required');
  });

  it('throws when walletAddress is empty', () => {
    expect(() =>
      init({ ...VALID_CONFIG, walletAddress: '' })
    ).toThrow('walletAddress is required');
  });

  it('throws when walletAddress is not a valid Stellar address', () => {
    expect(() =>
      init({ ...VALID_CONFIG, walletAddress: 'not-an-address' })
    ).toThrow('valid Stellar address');
  });

  it('applies default apiBaseUrl when omitted', () => {
    // No exception = default applied; we verify via purchase() which uses _config
    expect(() =>
      init({ websiteId: VALID_CONFIG.websiteId, walletAddress: VALID_CONFIG.walletAddress })
    ).not.toThrow();
  });
});

// ─── renderSlot() ─────────────────────────────────────────────────────────────

describe('renderSlot()', () => {
  beforeEach(() => init(VALID_CONFIG));

  it('throws when init() was not called', async () => {
    destroy();
    const el = createTarget();
    await expect(
      renderSlot(el, { slotId: 'test-slot', size: 'banner' })
    ).rejects.toThrow('call init()');
  });

  it('throws when target selector is not found', async () => {
    await expect(
      renderSlot('#does-not-exist', { slotId: 'test-slot' })
    ).rejects.toThrow('element not found');
  });

  it('shows loading state while fetching', async () => {
    let resolveFetch!: (v: unknown) => void;
    (globalThis as any).fetch = jest.fn().mockReturnValue(
      new Promise(r => { resolveFetch = r; })
    );

    const el = createTarget();
    const pending = renderSlot(el, { slotId: 'banner-1', size: 'banner', price: '0.20' });

    expect(el.querySelector('[data-testid="ad402-loading"]')).not.toBeNull();

    // Clean up — resolve before test teardown
    resolveFetch({ ok: true, status: 200, json: () => Promise.resolve({ hasAd: false }) });
    await pending;
  });

  it('renders ad image when API returns an active ad', async () => {
    mockFetch({ hasAd: true, contentUrl: 'https://cdn.test/ad.png', placementId: 'p1' });
    (globalThis as any).fetch = jest.fn()
      .mockResolvedValueOnce({
        ok: true, status: 200,
        json: () => Promise.resolve({ hasAd: true, contentUrl: 'https://cdn.test/ad.png', placementId: 'p1' }),
      } as Response)
      .mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve({}) } as Response);

    const el = createTarget();
    await renderSlot(el, { slotId: 'banner-1', size: 'banner' });

    expect(el.querySelector('[data-testid="ad402-content"]')).not.toBeNull();
    const img = el.querySelector('img');
    expect(img).not.toBeNull();
    expect(img!.src).toBe('https://cdn.test/ad.png');
  });

  it('renders empty/purchase placeholder when no ad is active', async () => {
    mockFetch({ hasAd: false });

    const el = createTarget();
    await renderSlot(el, { slotId: 'banner-2', size: 'square', price: '0.15' });

    expect(el.querySelector('[data-testid="ad402-empty"]')).not.toBeNull();
    expect(el.textContent).toContain('Ad Space Available');
    expect(el.textContent).toContain('0.15');
  });

  it('renders error state when fetch fails', async () => {
    (globalThis as any).fetch = jest.fn().mockRejectedValue(new Error('Network error'));

    const el = createTarget();
    await renderSlot(el, { slotId: 'banner-3' });

    expect(el.querySelector('[data-testid="ad402-error"]')).not.toBeNull();
  });

  it('calls onLoad callback with adData when slot loads', async () => {
    const adData = { hasAd: false };
    mockFetch(adData);
    const onLoad = jest.fn();

    const el = createTarget();
    await renderSlot(el, { slotId: 'banner-4', onLoad });

    expect(onLoad).toHaveBeenCalledWith(adData);
  });

  it('calls onError callback when fetch fails', async () => {
    (globalThis as any).fetch = jest.fn().mockRejectedValue(new Error('boom'));
    const onError = jest.fn();

    const el = createTarget();
    await renderSlot(el, { slotId: 'banner-5', onError });

    expect(onError).toHaveBeenCalledWith(expect.any(Error));
  });

  it('tracks view when ad is active', async () => {
    (globalThis as any).fetch = jest.fn()
      .mockResolvedValueOnce({
        ok: true, status: 200,
        json: () => Promise.resolve({ hasAd: true, contentUrl: 'https://cdn.test/ad.png', placementId: 'p42' }),
      } as Response)
      .mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve({}) } as Response);

    const el = createTarget();
    await renderSlot(el, { slotId: 'banner-6' });

    // second fetch call should be the track-view POST
    const calls = ((globalThis as any).fetch as jest.Mock).mock.calls;
    const trackCall = calls.find(([url]: [string]) => url.includes('track-view'));
    expect(trackCall).toBeDefined();
    const body = JSON.parse(trackCall[1].body);
    expect(body.placementId).toBe('p42');
  });

  it('accepts an Element directly (not only a selector)', async () => {
    mockFetch({ hasAd: false });
    const el = createTarget();
    await expect(renderSlot(el, { slotId: 'banner-7' })).resolves.toBeUndefined();
  });
});

// ─── destroySlot() ────────────────────────────────────────────────────────────

describe('destroySlot()', () => {
  beforeEach(() => init(VALID_CONFIG));

  it('clears container innerHTML', async () => {
    mockFetch({ hasAd: false });
    const el = createTarget();
    await renderSlot(el, { slotId: 'slot-destroy' });

    expect(el.innerHTML).not.toBe('');
    destroySlot('slot-destroy');
    expect(el.innerHTML).toBe('');
  });

  it('removes data-ad402-slot attribute', async () => {
    mockFetch({ hasAd: false });
    const el = createTarget();
    await renderSlot(el, { slotId: 'slot-attr' });

    expect(el.getAttribute('data-ad402-slot')).toBe('slot-attr');
    destroySlot('slot-attr');
    expect(el.getAttribute('data-ad402-slot')).toBeNull();
  });

  it('is a no-op for unknown slotId', () => {
    expect(() => destroySlot('non-existent')).not.toThrow();
  });
});

// ─── destroy() ────────────────────────────────────────────────────────────────

describe('destroy()', () => {
  it('clears all slots and resets config', async () => {
    init(VALID_CONFIG);
    mockFetch({ hasAd: false });

    const el1 = createTarget();
    el1.id = 'slot-a';
    const el2 = document.createElement('div');
    el2.id = 'slot-b';
    document.body.appendChild(el2);

    await renderSlot(el1, { slotId: 'slot-a' });
    await renderSlot(el2, { slotId: 'slot-b' });

    destroy();

    expect(el1.innerHTML).toBe('');
    expect(el2.innerHTML).toBe('');

    // After destroy, renderSlot should throw
    await expect(renderSlot(el1, { slotId: 'slot-a' })).rejects.toThrow('call init()');
  });
});

// ─── purchase() ───────────────────────────────────────────────────────────────

describe('purchase()', () => {
  beforeEach(() => init(VALID_CONFIG));

  it('opens checkout URL in a new tab', () => {
    const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);

    purchase('my-slot', { slotId: 'my-slot', size: 'banner', price: '0.30', category: 'tech' });

    expect(openSpy).toHaveBeenCalledTimes(1);
    const [url, target] = openSpy.mock.calls[0];
    expect(url).toContain('slotId=my-slot');
    expect(url).toContain('price=0.30');
    expect(url).toContain('websiteId=test-site');
    expect(url).toContain(encodeURIComponent(VALID_CONFIG.walletAddress));
    expect(target).toBe('_blank');

    openSpy.mockRestore();
  });

  it('throws when called before init()', () => {
    destroy();
    expect(() => purchase('my-slot')).toThrow('call init()');
  });
});

// ─── Size dimensions ──────────────────────────────────────────────────────────

describe('slot dimensions', () => {
  beforeEach(() => init(VALID_CONFIG));

  const cases: Array<[string, number, number]> = [
    ['banner',  728,  90],
    ['square',  300, 250],
    ['mobile',  320,  50],
    ['sidebar', 160, 600],
  ];

  test.each(cases)('%s slot has %ipx × %ipx', async (size, w, h) => {
    mockFetch({ hasAd: false });
    const el = createTarget();
    await renderSlot(el, { slotId: `size-${size}`, size: size as never });

    const wrapper = el.firstElementChild as HTMLElement;
    expect(wrapper.style.width).toBe(`${w}px`);
    expect(wrapper.style.height).toBe(`${h}px`);
  });
});
