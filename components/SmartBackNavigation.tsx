'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

function fallbackFor(path: string) {
  if (path.startsWith('/settings/')) return '/settings';
  if (path.startsWith('/messages/')) return '/messages';
  if (path.startsWith('/u/')) return '/orbit';
  if (path.startsWith('/phantom/')) return '/profile';
  if (path === '/settings') return '/profile';
  if (path === '/activity') return '/';
  return '/';
}

export default function SmartBackNavigation() {
  const pathname = usePathname();
  const router = useRouter();
  const pathRef = useRef(pathname);
  const routerRef = useRef(router);
  const closeOverlayRef = useRef<() => boolean>(() => false);
  const lastRootBack = useRef(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [toast, setToast] = useState('');

  useEffect(() => { pathRef.current = pathname; routerRef.current = router; }, [pathname, router]);

  const showExitToast = useCallback(() => {
    setToast('Press back again to exit WAYSS');
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => {
      lastRootBack.current = 0;
      setToast('');
    }, 2000);
  }, []);

  const closeTopOverlay = useCallback(() => {
    const closeEvent = new CustomEvent('wayss:close-overlay', { cancelable: true });
    window.dispatchEvent(closeEvent);
    if (closeEvent.defaultPrevented) return true;
    const overlay = document.querySelector(
      '[data-wayss-back-overlay="true"], dialog[open], [role="dialog"], .modal-backdrop, .qc-create, .qc-more-menu, .story-viewer, .media-viewer, .image-viewer, .bottom-sheet'
    );
    if (!overlay) return false;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    return true;
  }, []);

  useEffect(() => { closeOverlayRef.current = closeTopOverlay; }, [closeTopOverlay]);

  const performBack = useCallback((nativeCanGoBack?: boolean) => {
    if (closeOverlayRef.current()) return;

    const path = pathRef.current;
    if (path === '/') {
      const now = Date.now();
      if (lastRootBack.current && now - lastRootBack.current <= 2000) {
        lastRootBack.current = 0;
        setToast('');
        if (toastTimer.current) clearTimeout(toastTimer.current);
        if (Capacitor.isNativePlatform()) void App.exitApp();
        return;
      }
      lastRootBack.current = now;
      showExitToast();
      return;
    }

    // Let the Next.js router own in-app history. Capacitor's canGoBack can
    // describe the WebView document history, not the Next.js route stack.
    if (window.history.length > 1 || nativeCanGoBack === true) {
      routerRef.current.back();
      return;
    }
    routerRef.current.replace(fallbackFor(path));
  }, [showExitToast]);

  const performBackRef = useRef(performBack);
  useEffect(() => { performBackRef.current = performBack; }, [performBack]);

  useEffect(() => {
    const onBackRequest = () => performBackRef.current();
    const onPopState = () => {
      // Browser back is already moving history; this listener intentionally
      // does not push another entry or navigate again.
      lastRootBack.current = 0;
      setToast('');
    };
    window.addEventListener('wayss:back-request', onBackRequest);
    window.addEventListener('popstate', onPopState);

    let active = true;
    let listener: { remove: () => Promise<void> } | undefined;
    if (Capacitor.isNativePlatform()) {
      void App.addListener('backButton', ({ canGoBack }) => {
        performBackRef.current(canGoBack);
      }).then(handle => {
        if (active) listener = handle;
        else void handle.remove();
      }).catch(error => console.warn('WAYSS native back listener could not start', error));
    }

    return () => {
      active = false;
      window.removeEventListener('wayss:back-request', onBackRequest);
      window.removeEventListener('popstate', onPopState);
      if (listener) void listener.remove();
    };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  if (!toast) return null;
  return (
    <div role="status" aria-live="polite" className="wayss-back-toast" style={{
      position: 'fixed', zIndex: 10000, left: '50%',
      bottom: 'calc(env(safe-area-inset-bottom, 0px) + 88px)',
      transform: 'translateX(-50%)', padding: '11px 16px',
      border: '1px solid rgba(255,255,255,.12)', borderRadius: 999,
      background: '#17181F', color: '#F5F5F7',
      boxShadow: '0 8px 28px rgba(0,0,0,.32)', fontSize: 13,
      fontWeight: 600, whiteSpace: 'nowrap', pointerEvents: 'none'
    }}>
      {toast}
    </div>
  );
}
