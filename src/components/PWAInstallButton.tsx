import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  if (!isInstallable && !isIOS && !isInIframe) {
    // Still provide a compact button on desktop/Android browsers if beforeinstallprompt hasn't fired yet
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          title="Install ShiftLedger as an app"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-600/40 dark:border-emerald-500/50 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Install App</span>
          <span className="sm:hidden">Install</span>
        </button>

        {showGuide && (
          <InstallGuideModal isIOS={false} isInIframe={false} onClose={() => setShowGuide(false)} />
        )}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Install ShiftLedger as an app"
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>

      {showGuide && (
        <InstallGuideModal
          isIOS={isIOS}
          isInIframe={isInIframe}
          onClose={() => setShowGuide(false)}
        />
      )}
    </>
  );
};

interface InstallGuideModalProps {
  isIOS: boolean;
  isInIframe: boolean;
  onClose: () => void;
}

const InstallGuideModal: React.FC<InstallGuideModalProps> = ({
  isIOS,
  isInIframe,
  onClose,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-guide-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
    >
      <div className="w-full max-w-md bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Smartphone className="w-4 h-4" />
            </div>
            <h2
              id="pwa-install-guide-title"
              className="font-display text-base font-bold text-slate-900 dark:text-white"
            >
              Install ShiftLedger App
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install guide"
            className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-sm text-slate-700 dark:text-zinc-200 leading-relaxed">
          {isInIframe ? (
            <>
              <p>
                App installation is blocked inside the preview frame. Open your app URL directly in Chrome, Edge, or Safari first:
              </p>
              <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-zinc-300">
                <li>Click <strong>Open in new tab</strong> on the preview toolbar.</li>
                <li>Tap the <strong>Install App</strong> button or use your browser menu → <strong>Install app</strong> / <strong>Add to Home Screen</strong>.</li>
              </ol>
            </>
          ) : isIOS ? (
            <>
              <p>Install ShiftLedger on your iPhone or iPad:</p>
              <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-zinc-300">
                <li>Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to launch ShiftLedger like a native app.</li>
              </ol>
            </>
          ) : (
            <>
              <p>Install ShiftLedger from your browser:</p>
              <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-zinc-300">
                <li>Open Chrome or Edge on your phone or desktop.</li>
                <li>Open the browser address bar install icon or menu (<strong>⋮</strong>) → <strong>Install app</strong> / <strong>Add to Home Screen</strong>.</li>
              </ol>
            </>
          )}

          <div className="pt-2">
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-zinc-800 text-white text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
