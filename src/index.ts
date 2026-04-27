// Main exports
export { Ad402Provider, useAd402Context, useAd402Config, useAd402Api } from './components/Ad402Provider';
export { Ad402Slot } from './components/Ad402Slot';
export { Ad402ErrorBoundary } from './components/Ad402ErrorBoundary';

// Hook exports
export { useAd402Slot } from './hooks/useAd402Slot';

// Type exports
export type {
  Ad402Config,
  Ad402SlotConfig,
  Ad402Theme,
  PaymentConfig,
  AdData,
  SlotInfo,
  QueueInfo,
  Ad402ProviderProps,
  AdResponse,
  QueueResponse,
  Ad402Error,
  Ad402ErrorType,
  UseAd402SlotReturn,
  Ad402ContextType
} from './types';

// Utility exports
export {
  createDefaultConfig,
  validateConfig,
  isValidUrl,
  isValidColor,
  formatPrice,
  formatTimeRemaining,
  generateCheckoutUrl,
  generateUploadUrl,
  fetchAdData,
  fetchQueueInfo,
  createAdDataHook,
  generateSlotId,
  parseSlotConfigFromUrl,
  trackAdEvent,
  retryAsync
} from './utils';

// Default export
export { Ad402Provider as default } from './components/Ad402Provider';

// Vanilla JS SDK (framework-agnostic)
export {
  init as vanillaInit,
  renderSlot as vanillaRenderSlot,
  destroySlot as vanillaDestroySlot,
  destroy as vanillaDestroy,
  purchase as vanillaPurchase,
} from './vanilla';
export type { VanillaConfig, SlotOptions, AdPayload } from './vanilla';
