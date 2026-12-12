declare global {
  interface Window {
    NearGrowAndroid?: {
      openLocationSettings: () => void;
      openAppSettings: () => void;
    };
    addEventListener(type: 'neargrow-location-settings-return', listener: EventListener): void;
    removeEventListener(type: 'neargrow-location-settings-return', listener: EventListener): void;
  }
}

export function hasNativeLocationSettings(): boolean {
  return typeof window !== 'undefined' && typeof window.NearGrowAndroid?.openLocationSettings === 'function';
}

export function openNativeLocationSettings(): boolean {
  if (!hasNativeLocationSettings()) return false;
  window.NearGrowAndroid?.openLocationSettings();
  return true;
}

export function openNativeAppSettings(): boolean {
  if (typeof window === 'undefined' || typeof window.NearGrowAndroid?.openAppSettings !== 'function') return false;
  window.NearGrowAndroid.openAppSettings();
  return true;
}
