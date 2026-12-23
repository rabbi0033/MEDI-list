import React, { useState } from 'react';
import { Download, Share, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLedger } from '../context/LedgerContext';
import { Modal } from './Modal';

interface PWAInstallButtonProps {
  compact?: boolean;
  onOpenHub?: () => void;
}

export function PWAInstallButton({ compact = false, onOpenHub }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { language } = useLedger();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const label =
    language === 'bn'
      ? isIOS
        ? 'হোম স্ক্রিনে যোগ করুন'
        : 'ফোনে ইনস্টল করুন'
      : isIOS
        ? 'Add to Home Screen'
        : 'Install on Phone';

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    if (onOpenHub) {
      onOpenHub();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={
          compact
            ? 'min-h-[40px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#0F766E] to-[#0B5D6B] hover:from-[#115E59] hover:to-[#0A4F5C] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap active:scale-[0.97] transition-all cursor-pointer'
            : 'w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0F766E] to-[#0B5D6B] hover:from-[#115E59] hover:to-[#0A4F5C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm shadow-[#0F766E]/25 active:scale-[0.98] transition-all cursor-pointer'
        }
      >
        {isInstallable ? (
          <Download className="w-4 h-4 shrink-0" />
        ) : (
          <Smartphone className="w-4 h-4 shrink-0" />
        )}
        <span>{label}</span>
      </button>

      <Modal
        open={showGuide}
        onClose={() => setShowGuide(false)}
        title={language === 'bn' ? 'ফোনে MEDI list ইনস্টল করুন' : 'Install MEDI list on Your Phone'}
      >
        <div className="space-y-4 text-sm text-[#334155] dark:text-[#CBD5E1]">
          {isIOS ? (
            <ol className="space-y-2.5 list-decimal list-inside">
              <li>
                {language === 'bn' ? (
                  <>
                    Safari ব্রাউজারের নিচে <strong>Share</strong> (<Share className="w-3.5 h-3.5 inline" />) আইকনে ট্যাপ করুন।
                  </>
                ) : (
                  <>
                    Tap the <strong>Share</strong> (<Share className="w-3.5 h-3.5 inline" />) button in Safari.
                  </>
                )}
              </li>
              <li>
                {language === 'bn' ? (
                  <>
                    নিচে স্ক্রল করে <strong>Add to Home Screen</strong> নির্বাচন করুন।
                  </>
                ) : (
                  <>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </>
                )}
              </li>
              <li>
                {language === 'bn' ? (
                  <>
                    উপরে ডানদিকে <strong>Add</strong> চাপুন।
                  </>
                ) : (
                  <>
                    Tap <strong>Add</strong> in the top-right corner.
                  </>
                )}
              </li>
            </ol>
          ) : (
            <ol className="space-y-2.5 list-decimal list-inside">
              <li>
                {language === 'bn' ? (
                  <>
                    Chrome ব্রাউজারের উপরে ডানদিকে <strong>মেনু (⋮)</strong> আইকনে ট্যাপ করুন।
                  </>
                ) : (
                  <>
                    Tap the browser <strong>Menu (⋮)</strong> button in Chrome.
                  </>
                )}
              </li>
              <li>
                {language === 'bn' ? (
                  <>
                    <strong>Install app</strong> অথবা <strong>Add to Home screen</strong> নির্বাচন করুন।
                  </>
                ) : (
                  <>
                    Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </>
                )}
              </li>
            </ol>
          )}

          <button
            type="button"
            onClick={() => setShowGuide(false)}
            className="w-full min-h-[44px] rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold cursor-pointer"
          >
            {language === 'bn' ? 'বুঝেছি' : 'Got It'}
          </button>
        </div>
      </Modal>
    </>
  );
}
