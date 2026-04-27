/**
 * Ad402 Vanilla JS SDK
 * Framework-agnostic ad slot integration — works in any HTML page, WordPress, etc.
 *
 * Usage:
 *   Ad402.init({ websiteId: 'my-site', walletAddress: '0x...' });
 *   Ad402.renderSlot('#header-banner', { slotId: 'header-banner', size: 'banner', price: '0.25' });
 */

export type VanillaConfig = {
  websiteId: string;
  walletAddress: string;
  apiBaseUrl?: string;
  theme?: {
    primaryColor?: string;
    backgroundColor?: string;
    textColor?: string;
    borderColor?: string;
  };
};

export type SlotOptions = {
  slotId: string;
  size?: 'banner' | 'square' | 'mobile' | 'sidebar';
  price?: string;
  category?: string;
  durations?: string[];
  onLoad?: (adData: AdPayload) => void;
  onError?: (error: Error) => void;
};

export type AdPayload = {
  hasAd: boolean;
  contentUrl?: string;
  expiresAt?: number;
  placementId?: string;
  amountPaid?: string;
  advertiserAddress?: string;
};

type SlotEntry = {
  container: Element;
  options: SlotOptions;
  cleanupFns: Array<() => void>;
};

// Size → pixel dimensions
const SIZE_DIMENSIONS: Record<string, { width: number; height: number }> = {
  banner:  { width: 728, height: 90  },
  square:  { width: 300, height: 250 },
  mobile:  { width: 320, height: 50  },
  sidebar: { width: 160, height: 600 },
};

// ─── Internal state ────────────────────────────────────────────────────────────

let _config: VanillaConfig | null = null;
const _slots = new Map<string, SlotEntry>();

// ─── Public API ────────────────────────────────────────────────────────────────

/**
 * Initialize the SDK. Must be called before renderSlot().
 * Throws if required fields are missing or invalid.
 */
export function init(config: VanillaConfig): void {
  if (!config.websiteId) throw new Error('Ad402: websiteId is required');
  if (!config.walletAddress) throw new Error('Ad402: walletAddress is required');
  if (!/^G[A-Z2-7]{55}$/.test(config.walletAddress)) {
    throw new Error('Ad402: walletAddress must be a valid Stellar address (G...)');
  }
  _config = {
    apiBaseUrl: 'https://ad402.io',
    ...config,
    theme: {
      primaryColor:   '#000000',
      backgroundColor:'#ffffff',
      textColor:      '#000000',
      borderColor:    '#e5e5e5',
      ...config.theme,
    },
  };
}

/**
 * Render an ad slot inside the given CSS selector or Element.
 * If the slot already has an active ad the content is displayed; otherwise
 * a "purchase" placeholder is shown.
 */
export async function renderSlot(
  target: string | Element,
  options: SlotOptions
): Promise<void> {
  assertInitialized();

  const container =
    typeof target === 'string' ? document.querySelector(target) : target;

  if (!container) {
    throw new Error(`Ad402: element not found: "${target}"`);
  }

  const entry: SlotEntry = { container, options, cleanupFns: [] };
  _slots.set(options.slotId, entry);

  _setLoadingState(container, options);

  try {
    const adData = await _fetchAdData(options.slotId);
    if (adData.hasAd) {
      _renderAdContent(container, adData, options);
      _trackView(options.slotId, adData.placementId);
    } else {
      _renderEmptySlot(container, options);
    }
    options.onLoad?.(adData);
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    _renderErrorState(container, error);
    options.onError?.(error);
  }
}

/**
 * Remove a previously rendered slot from the DOM and clean up listeners.
 */
export function destroySlot(slotId: string): void {
  const entry = _slots.get(slotId);
  if (!entry) return;
  entry.cleanupFns.forEach(fn => fn());
  entry.container.innerHTML = '';
  entry.container.removeAttribute('data-ad402-slot');
  _slots.delete(slotId);
}

/**
 * Destroy all rendered slots and reset SDK state.
 */
export function destroy(): void {
  for (const slotId of Array.from(_slots.keys())) {
    destroySlot(slotId);
  }
  _config = null;
}

/**
 * Programmatically open the checkout page for a slot.
 */
export function purchase(slotId: string, overrideOptions?: Partial<SlotOptions>): void {
  assertInitialized();
  const entry = _slots.get(slotId);
  const opts = { ...(entry?.options ?? {}), ...overrideOptions, slotId };

  const params = new URLSearchParams({
    slotId,
    price:        opts.price        ?? '0.10',
    size:         opts.size         ?? 'banner',
    category:     opts.category     ?? 'general',
    durations:    (opts.durations   ?? ['30m', '1h', '6h', '24h']).join(','),
    websiteId:    _config!.websiteId,
    walletAddress: _config!.walletAddress,
  });

  window.open(`${_config!.apiBaseUrl}/checkout?${params.toString()}`, '_blank');
}

// ─── Internal helpers ──────────────────────────────────────────────────────────

function assertInitialized(): void {
  if (!_config) throw new Error('Ad402: call init() before using the SDK');
}

async function _fetchAdData(slotId: string): Promise<AdPayload> {
  const res = await fetch(`${_config!.apiBaseUrl}/api/ads/${encodeURIComponent(slotId)}`);
  if (!res.ok) throw new Error(`Ad402: API error ${res.status}`);
  return res.json() as Promise<AdPayload>;
}

function _trackView(slotId: string, placementId?: string): void {
  if (!placementId) return;
  // fire-and-forget
  fetch(`${_config!.apiBaseUrl}/api/track-view`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slotId, placementId, timestamp: Date.now() }),
  }).catch(() => { /* non-critical */ });
}

function _getDimensions(size?: string): { width: number; height: number } {
  return SIZE_DIMENSIONS[size ?? 'banner'] ?? SIZE_DIMENSIONS['banner'];
}

function _applyBaseStyles(el: HTMLElement, options: SlotOptions): void {
  const { width, height } = _getDimensions(options.size);
  const theme = _config!.theme!;
  el.style.cssText = [
    `width:${width}px`,
    `height:${height}px`,
    `background:${theme.backgroundColor}`,
    `border:1px solid ${theme.borderColor}`,
    `color:${theme.textColor}`,
    `font-family:JetBrains Mono,monospace`,
    `display:flex`,
    `align-items:center`,
    `justify-content:center`,
    `overflow:hidden`,
    `box-sizing:border-box`,
  ].join(';');
}

function _setLoadingState(container: Element, options: SlotOptions): void {
  container.setAttribute('data-ad402-slot', options.slotId);
  const wrapper = document.createElement('div');
  _applyBaseStyles(wrapper, options);
  wrapper.setAttribute('data-testid', 'ad402-loading');
  wrapper.textContent = 'Loading…';
  container.innerHTML = '';
  container.appendChild(wrapper);
}

function _renderAdContent(
  container: Element,
  adData: AdPayload,
  options: SlotOptions
): void {
  const { width, height } = _getDimensions(options.size);

  const wrapper = document.createElement('div');
  _applyBaseStyles(wrapper, options);
  wrapper.setAttribute('data-testid', 'ad402-content');

  if (adData.contentUrl) {
    const img = document.createElement('img');
    img.src = adData.contentUrl;
    img.alt = 'Advertisement';
    img.style.cssText = `width:100%;height:100%;object-fit:cover`;

    const handleClick = (): void => {
      _trackClick(options.slotId, adData.placementId);
    };
    img.addEventListener('click', handleClick);

    const entry = _slots.get(options.slotId);
    entry?.cleanupFns.push(() => img.removeEventListener('click', handleClick));

    wrapper.appendChild(img);
  } else {
    wrapper.textContent = 'Ad';
  }

  container.innerHTML = '';
  container.appendChild(wrapper);
}

function _renderEmptySlot(container: Element, options: SlotOptions): void {
  const wrapper = document.createElement('div');
  _applyBaseStyles(wrapper, options);
  wrapper.setAttribute('data-testid', 'ad402-empty');
  wrapper.style.cursor = 'pointer';
  wrapper.style.flexDirection = 'column';
  wrapper.style.gap = '6px';

  const icon = document.createElement('div');
  icon.textContent = '💳';
  icon.style.fontSize = '24px';

  const title = document.createElement('div');
  title.style.cssText = 'font-size:13px;font-weight:bold';
  title.textContent = 'Ad Space Available';

  const sub = document.createElement('div');
  sub.style.cssText = `font-size:11px;opacity:0.6`;
  sub.textContent = `from ${options.price ?? '0.10'} USDC`;

  const handleClick = (): void => purchase(options.slotId, options);
  wrapper.addEventListener('click', handleClick);

  const entry = _slots.get(options.slotId);
  entry?.cleanupFns.push(() => wrapper.removeEventListener('click', handleClick));

  wrapper.append(icon, title, sub);
  container.innerHTML = '';
  container.appendChild(wrapper);
}

function _renderErrorState(container: Element, error: Error): void {
  const wrapper = document.createElement('div');
  wrapper.setAttribute('data-testid', 'ad402-error');
  wrapper.style.cssText = 'display:flex;align-items:center;justify-content:center;padding:8px;color:#c00;font-size:12px;font-family:monospace';
  wrapper.textContent = `Ad unavailable`;
  wrapper.setAttribute('title', error.message);
  container.innerHTML = '';
  container.appendChild(wrapper);
}

function _trackClick(slotId: string, placementId?: string): void {
  if (!placementId) return;
  fetch(`${_config!.apiBaseUrl}/api/analytics`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slotId, placementId, eventType: 'click', timestamp: Date.now() }),
  }).catch(() => { /* non-critical */ });
}

// ─── Browser global ────────────────────────────────────────────────────────────

if (typeof window !== 'undefined') {
  (window as Window & typeof globalThis & { Ad402?: unknown }).Ad402 = {
    init,
    renderSlot,
    destroySlot,
    destroy,
    purchase,
  };
}
