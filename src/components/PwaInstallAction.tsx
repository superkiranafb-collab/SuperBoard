"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export default function PwaInstallAction() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)");
    const checkInstalled = () => {
      const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
      setInstalled(standalone.matches || iosStandalone);
    };
    const capturePrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    };
    checkInstalled();
    standalone.addEventListener("change", checkInstalled);
    window.addEventListener("beforeinstallprompt", capturePrompt);
    window.addEventListener("appinstalled", checkInstalled);
    return () => {
      standalone.removeEventListener("change", checkInstalled);
      window.removeEventListener("beforeinstallprompt", capturePrompt);
      window.removeEventListener("appinstalled", checkInstalled);
    };
  }, []);

  if (installed) return null;

  async function handleClick() {
    if (!promptEvent) {
      setHelpOpen((value) => !value);
      return;
    }
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
      setPromptEvent(null);
    } catch {
      setHelpOpen(true);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleClick}
        aria-expanded={helpOpen}
        aria-controls="pwa-install-help"
        className="w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold hover:bg-canvas"
      >
        <Download size={16} className="text-ink-400" />
        {promptEvent ? "Install SuperGate app" : "Add SuperGate to home screen"}
      </button>
      {helpOpen && (
        <p id="pwa-install-help" role="status" className="px-3 pb-2 text-[11px] leading-relaxed text-ink-500">
          {/iPad|iPhone|iPod/.test(typeof navigator === "undefined" ? "" : navigator.userAgent)
            ? "In Safari, tap Share, then Add to Home Screen."
            : "Open your browser menu and choose Install app or Add to Home screen."}
        </p>
      )}
    </div>
  );
}
