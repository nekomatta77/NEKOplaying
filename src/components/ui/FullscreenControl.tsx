import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Download,
  Maximize2,
  Minimize2,
  PlusSquare,
  Share,
  X,
} from 'lucide-react';
import { ArcadeButton } from './ArcadeButton';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

interface DocumentWithWebkitFullscreen extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface ElementWithWebkitFullscreen extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as NavigatorWithStandalone;
  return (
    nav.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches
  );
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function getFullscreenElement(): Element | null {
  const doc = document as DocumentWithWebkitFullscreen;
  return document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

function canUseFullscreenApi(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as ElementWithWebkitFullscreen;
  return (
    typeof el.requestFullscreen === 'function' ||
    typeof el.webkitRequestFullscreen === 'function'
  );
}

export function FullscreenControl() {
  const [standalone, setStandalone] = useState<boolean>(() => isRunningStandalone());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);

  const ios = isIosDevice();
  const supportsFs = canUseFullscreenApi();

  useEffect(() => {
    const updateFs = () => {
      setIsFullscreen(Boolean(getFullscreenElement()));
      setStandalone(isRunningStandalone());
    };

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setInstallPrompt(null);
      setStandalone(true);
    };

    updateFs();
    document.addEventListener('fullscreenchange', updateFs);
    document.addEventListener('webkitfullscreenchange', updateFs);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);

    return () => {
      document.removeEventListener('fullscreenchange', updateFs);
      document.removeEventListener('webkitfullscreenchange', updateFs);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  // Если уже запущено с экрана «Домой» (PWA) — браузерных панелей и так нет
  if (standalone) {
    return null;
  }

  const handleToggleFullscreen = async () => {
    if (ios && !supportsFs) {
      setShowIosGuide(true);
      return;
    }

    const doc = document as DocumentWithWebkitFullscreen;
    const el = document.documentElement as ElementWithWebkitFullscreen;

    try {
      if (getFullscreenElement()) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } else if (el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: 'hide' });
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      } else if (ios) {
        setShowIosGuide(true);
      }
    } catch {
      if (ios) {
        setShowIosGuide(true);
      }
    }
  };

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  return (
    <>
      <div className="flex items-center gap-2">
        {installPrompt && (
          <button
            type="button"
            onClick={() => void handleInstallApp()}
            title="Установить на экран (без рамок браузера)"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-500/35 bg-violet-500/15 text-violet-200 transition hover:bg-violet-500/25 hover:text-white cursor-pointer"
          >
            <Download className="h-4 w-4" />
          </button>
        )}

        {(supportsFs || ios) && (
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            title={isFullscreen ? 'Выйти из полного экрана' : 'Во весь экран'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#0B0E14]/80 text-slate-300 transition hover:border-white/20 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Короткая подсказка для iPhone (Safari не поддерживает Fullscreen API) */}
      <AnimatePresence>
        {showIosGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowIosGuide(false)}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.96 }}
              transition={{ duration: 0.16 }}
              className="relative z-10 w-full max-w-sm rounded-3xl border border-white/10 bg-[#131824] p-5 shadow-2xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-white">
                  Полный экран на iPhone
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIosGuide(false)}
                  className="rounded-xl p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white cursor-pointer"
                  aria-label="Закрыть"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mb-5 space-y-3 text-sm text-slate-300">
                <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#0B0E14]/80 p-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
                    <Share className="h-4 w-4" />
                  </div>
                  <span>
                    Нажми <strong className="text-white">Поделиться</strong> внизу Safari
                  </span>
                </div>

                <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#0B0E14]/80 p-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                    <PlusSquare className="h-4 w-4" />
                  </div>
                  <span>
                    Выбери <strong className="text-white">На экран «Домой»</strong> и открой игру с рабочего стола
                  </span>
                </div>
              </div>

              <ArcadeButton
                variant="violet"
                fullWidth
                onClick={() => setShowIosGuide(false)}
              >
                Понятно
              </ArcadeButton>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}