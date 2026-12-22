import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

/**
 * True only when running inside the native Android Capacitor shell.
 */
export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

/**
 * Keeps the Android system status bar color and icon contrast aligned with app Light/Dark mode.
 */
export async function syncAndroidStatusBar(isDark: boolean): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setBackgroundColor({ color: isDark ? '#151920' : '#FFFFFF' });
    // In Capacitor StatusBar: Style.Dark = light icons for dark backgrounds; Style.Light = dark icons for light backgrounds.
    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
  } catch {
    // Ignore on unsupported Android versions or browser runtime
  }
}

/**
 * Safely hides the native Android splash screen once the app shell is ready.
 */
export async function hideAndroidSplash(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await SplashScreen.hide();
  } catch {
    // Ignore if already hidden
  }
}

/**
 * Hooks the Android hardware/gesture back button.
 * Return `true` from `onBack` when handled in-app; returning `false` exits the app cleanly.
 */
export async function registerAndroidBackHandler(
  onBack: () => boolean,
): Promise<() => void> {
  if (!isNativeAndroid()) return () => {};
  try {
    const listener = await CapApp.addListener('backButton', () => {
      const handled = onBack();
      if (!handled) {
        void CapApp.exitApp();
      }
    });
    return () => {
      void listener.remove();
    };
  } catch {
    return () => {};
  }
}
