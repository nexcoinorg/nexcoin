'use client';

import { useEffect, useRef } from 'react';
import { ShieldAlert } from 'lucide-react';

/**
 * Global synchronous screenshot, screen-recording, and print deterrent mounted
 * at root layout across all NexCoin routes.
 *
 * Uses direct synchronous DOM mutations (hiding #nexcoin-app-root and revealing
 * #nexcoin-capture-shield immediately in the same event turn, before React
 * schedules an async re-render) to maximize defense against PrintScreen,
 * Windows key shortcuts (e.g. Win+Shift+S when Meta key reaches browser first),
 * tab/focus switches, print/Save-as-PDF, and getDisplayMedia screen recording.
 *
 * Note: No browser webpage can prevent kernel-level OS shortcuts hooked prior
 * to browser delivery or hardware screenshot buttons on mobile devices.
 */
export function ScreenCaptureGuard() {
  const lockUntilRef = useRef<number>(0);
  const unlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const isMac = /mac|iphone|ipad|ipod/i.test(
      `${navigator.platform || ''} ${navigator.userAgent || ''}`
    );

    const showShieldSync = (reason: string) => {
      const root = document.getElementById('nexcoin-app-root');
      const shield = document.getElementById('nexcoin-capture-shield');
      const title = document.getElementById('nexcoin-capture-shield-title');
      if (root) {
        root.style.visibility = 'hidden';
        root.style.opacity = '0';
        root.style.pointerEvents = 'none';
      }
      if (title) {
        title.textContent = reason;
      }
      if (shield) {
        shield.style.display = 'flex';
      }
    };

    const hideShieldSync = () => {
      if (Date.now() < lockUntilRef.current) return;
      if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
      const root = document.getElementById('nexcoin-app-root');
      const shield = document.getElementById('nexcoin-capture-shield');
      if (shield) {
        shield.style.display = 'none';
      }
      if (root) {
        root.style.visibility = '';
        root.style.opacity = '';
        root.style.pointerEvents = '';
      }
    };

    const triggerTimedShield = (reason: string, durationMs = 2400) => {
      lockUntilRef.current = Math.max(lockUntilRef.current, Date.now() + durationMs);
      showShieldSync(reason);

      if (unlockTimerRef.current) {
        clearTimeout(unlockTimerRef.current);
      }
      unlockTimerRef.current = setTimeout(() => {
        if (document.visibilityState === 'visible' && document.hasFocus()) {
          lockUntilRef.current = 0;
          hideShieldSync();
        }
      }, durationMs);
    };

    const activateBlurShield = () => {
      showShieldSync('Privacy Shield Active');
    };

    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      const tag = target.tagName.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
      return (target as HTMLElement).isContentEditable;
    };

    const attemptClearClipboard = () => {
      try {
        navigator.clipboard?.writeText?.('').catch(() => {});
      } catch {
        // Clipboard API may reject without prior user activation
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = typeof e.key === 'string' ? e.key.toLowerCase() : '';
      const code = typeof e.code === 'string' ? e.code.toLowerCase() : '';

      const isPrintScreen =
        key === 'printscreen' || code === 'printscreen' || e.keyCode === 44;
      const isWindowsMetaKey =
        !isMac &&
        (key === 'meta' ||
          key === 'os' ||
          code === 'metaleft' ||
          code === 'metaright' ||
          e.metaKey);
      const isPrintHotkey = (e.ctrlKey || e.metaKey) && key === 'p';
      const isMacScreenshot =
        e.metaKey &&
        e.shiftKey &&
        (key === '3' || key === '4' || key === '5' || key === '6');
      const isBrowserCapture =
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        (key === 's' || key === 'i' || key === 'j' || key === 'c');
      const isDevToolsOrSource =
        key === 'f12' || ((e.ctrlKey || e.metaKey) && key === 'u');

      if (
        isPrintScreen ||
        isWindowsMetaKey ||
        isPrintHotkey ||
        isMacScreenshot ||
        isBrowserCapture ||
        isDevToolsOrSource
      ) {
        e.preventDefault();
        e.stopPropagation();

        if (
          document.activeElement instanceof HTMLElement &&
          !isEditableTarget(document.activeElement)
        ) {
          document.activeElement.blur();
        }

        if (isPrintScreen || isWindowsMetaKey) {
          attemptClearClipboard();
          triggerTimedShield('Screen Capture Blocked', 2500);
        } else if (isPrintHotkey) {
          triggerTimedShield('Printing & Save-as-PDF Blocked', 2000);
        } else {
          triggerTimedShield('Screen Capture Protected', 2000);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = typeof e.key === 'string' ? e.key.toLowerCase() : '';
      const code = typeof e.code === 'string' ? e.code.toLowerCase() : '';
      const isPrintScreen =
        key === 'printscreen' || code === 'printscreen' || e.keyCode === 44;
      const isWindowsMetaKey =
        !isMac &&
        (key === 'meta' ||
          key === 'os' ||
          code === 'metaleft' ||
          code === 'metaright');

      if (isPrintScreen || isWindowsMetaKey) {
        e.preventDefault();
        attemptClearClipboard();
        triggerTimedShield('Screen Capture Blocked', 2500);
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        activateBlurShield();
      } else {
        hideShieldSync();
      }
    };

    const onBeforePrint = () => {
      triggerTimedShield('Printing Blocked', 2500);
    };

    const onContextMenu = (e: MouseEvent) => {
      if (!isEditableTarget(e.target)) {
        e.preventDefault();
      }
    };

    const onDragStart = (e: DragEvent) => {
      const target = e.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName.toLowerCase();
        if (
          tag === 'img' ||
          tag === 'svg' ||
          tag === 'canvas' ||
          !isEditableTarget(target)
        ) {
          e.preventDefault();
        }
      }
    };

    const mediaDevices = navigator.mediaDevices as
      | (MediaDevices & {
          __nexcoinOrigGetDisplayMedia?: MediaDevices['getDisplayMedia'];
        })
      | undefined;
    if (mediaDevices && typeof mediaDevices.getDisplayMedia === 'function') {
      try {
        if (!mediaDevices.__nexcoinOrigGetDisplayMedia) {
          mediaDevices.__nexcoinOrigGetDisplayMedia =
            mediaDevices.getDisplayMedia.bind(mediaDevices);
        }
        mediaDevices.getDisplayMedia = async () => {
          triggerTimedShield('Screen Recording Blocked', 2500);
          throw new DOMException(
            'Screen recording and capture are disabled on NexCoin.',
            'NotAllowedError'
          );
        };
      } catch {
        // Non-writable in locked-down browsers; Permissions-Policy header still enforces block
      }
    }

    // Immediate focus state check + lightweight 150ms focus watchdog
    if (document.visibilityState === 'hidden' || !document.hasFocus()) {
      activateBlurShield();
    }
    const focusWatchdog = setInterval(() => {
      if (document.visibilityState === 'hidden' || !document.hasFocus()) {
        activateBlurShield();
      } else if (Date.now() >= lockUntilRef.current) {
        hideShieldSync();
      }
    }, 150);

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', activateBlurShield);
    window.addEventListener('focus', hideShieldSync);
    window.addEventListener('pointerdown', hideShieldSync);
    window.addEventListener('pagehide', activateBlurShield);
    window.addEventListener('beforeprint', onBeforePrint);
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('contextmenu', onContextMenu, true);
    document.addEventListener('dragstart', onDragStart, true);

    return () => {
      clearInterval(focusWatchdog);
      if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', activateBlurShield);
      window.removeEventListener('focus', hideShieldSync);
      window.removeEventListener('pointerdown', hideShieldSync);
      window.removeEventListener('pagehide', activateBlurShield);
      window.removeEventListener('beforeprint', onBeforePrint);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('contextmenu', onContextMenu, true);
      document.removeEventListener('dragstart', onDragStart, true);
    };
  }, []);

  return (
    <>
      {/* Dedicated @media print fallback rendered only during print / Save as PDF */}
      <div
        data-print-shield="true"
        aria-hidden="true"
        className="hidden min-h-screen w-full flex-col items-center justify-center bg-[#0B0E11] px-6 text-center text-[#EAECEF]"
      >
        <p className="text-lg font-extrabold tracking-tight">
          NexCoin Security Protection
        </p>
        <p className="mt-2 max-w-md text-xs text-[#848E9C]">
          Printing, PDF export, and screen capture of account balances, P2P orders, and receipts are disabled.
        </p>
      </div>

      {/* Zero-lag DOM-controlled blackout shield */}
      <div
        id="nexcoin-capture-shield"
        data-capture-shield="true"
        role="dialog"
        aria-modal="true"
        aria-label="Screen capture protected"
        style={{ display: 'none' }}
        onClick={() => {
          if (
            Date.now() >= lockUntilRef.current &&
            document.visibilityState === 'visible'
          ) {
            const shield = document.getElementById('nexcoin-capture-shield');
            const root = document.getElementById('nexcoin-app-root');
            if (shield) shield.style.display = 'none';
            if (root) {
              root.style.visibility = '';
              root.style.opacity = '';
              root.style.pointerEvents = '';
            }
          }
        }}
        className="fixed inset-0 z-[99999] flex-col items-center justify-center bg-[#0B0E11] px-6 text-center text-[#EAECEF]"
      >
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#FCD535]/35 bg-[#FCD535]/10 text-[#FCD535]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2
          id="nexcoin-capture-shield-title"
          className="text-base font-extrabold tracking-tight text-white"
        >
          Screen Capture Blocked
        </h2>
        <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#848E9C]">
          Screenshots, screen capture, and printing are disabled across NexCoin pages. Click back inside the window to resume viewing.
        </p>
      </div>
    </>
  );
}
