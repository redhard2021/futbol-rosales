import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  EllipsisVertical,
  Globe,
  Pause,
  Play,
  Share,
  SquarePlus,
  X,
} from "lucide-react";
import "./install.css";

type InstallEvent = Event & {
  prompt(): Promise<{ outcome: string } | void>;
  userChoice?: Promise<{ outcome: string }>;
};
const display = window.matchMedia(
  "(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)",
);
const apple =
  /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const android = /Android/i.test(navigator.userAgent);
const embedded =
  (apple &&
    /AppleWebKit/i.test(navigator.userAgent) &&
    !/Safari|CriOS|FxiOS|EdgiOS/i.test(navigator.userAgent)) ||
  /Instagram|WhatsApp|FBAN|FBAV|; wv\)|LinkedInApp/i.test(navigator.userAgent);
const reminder = "rosales-install-after";
let after = 0;
let installed = false;
let deferred: InstallEvent | null = null;
function standalone() {
  return (
    installed ||
    display.matches ||
    !!(navigator as Navigator & { standalone?: boolean }).standalone
  );
}
// Capture the one-shot browser event even while auth is resolving or changing.
window.addEventListener("beforeinstallprompt", (e) => {
  if ("prompt" in e && !standalone()) {
    e.preventDefault();
    deferred = e as InstallEvent;
  }
});
window.addEventListener("appinstalled", () => {
  installed = true;
  deferred = null;
});
function postpone() {
  after = Date.now() + 7 * 86400000;
  try {
    localStorage.setItem(reminder, String(after));
  } catch {}
}

function Tutorial() {
  const [step, select] = useState(0);
  const [playing, play] = useState(
    () => !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => select((n) => (n + 1) % 3), 3600);
    return () => clearInterval(timer);
  }, [playing]);
  const action = apple ? "Agregar" : "Instalar";
  const target = apple ? "Agregar a Inicio" : "Agregar a pantalla principal";
  const instructions = apple
    ? [
        "En Safari, tocá Compartir. Si no lo ves, abrí el menú de la página.",
        "Bajá hasta Agregar a Inicio o Añadir a pantalla de inicio.",
        "Activá Abrir como app web si aparece y tocá Agregar.",
      ]
    : [
        "En Chrome, tocá los tres puntos junto a la dirección.",
        "Elegí Agregar a pantalla principal o Instalar y crear acceso directo.",
        "Tocá Instalar y confirmá. Si solo ves Crear acceso directo, podés usar esa opción.",
      ];
  return (
    <>
      <div className="tour" data-playing={playing} aria-hidden="true">
        <div key={step} className="tour-frame">
          {step === 0 ? (
            <>
              <Globe size={17} />
              <span>{location.hostname}</span>
              <b>{apple ? <Share /> : <EllipsisVertical />}</b>
            </>
          ) : step === 1 ? (
            <b>
              <SquarePlus size={18} />
              {target}
            </b>
          ) : (
            <>
              <img width="34" height="34" src="/icon-192.png" alt="" />
              <strong>Fútbol Rosales</strong>
              <b>{action}</b>
            </>
          )}
        </div>
      </div>
      <div className="tour-controls">
        <span>
          {apple ? "Safari" : "Chrome"} · Paso {step + 1} de 3
        </span>
        <button
          aria-label={playing ? "Pausar guía" : "Reproducir guía"}
          onClick={() => play(!playing)}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
      </div>
      {instructions.map((label, i) => (
        <button
          key={i}
          className="tour-step"
          aria-current={i === step ? "step" : undefined}
          onClick={() => {
            select(i);
            play(false);
          }}
        >
          <span>{i + 1}</span>
          {label}
        </button>
      ))}
    </>
  );
}

function ExternalBrowser() {
  const [copy, setCopy] = useState<"ready" | "done" | "manual">("ready");
  const url = location.origin + "/";
  return (
    <>
      <p>
        Abrí el menú de esta ventana y elegí{" "}
        <strong>Abrir en {apple ? "Safari" : "Chrome"}</strong>. Después tocá
        «Instalar aplicación» al pie de Fútbol Rosales.
      </p>
      <p>
        Si no aparece esa opción, copiá el enlace y pegalo en{" "}
        {apple ? "Safari" : "Chrome"}.
      </p>
      {copy === "manual" ? (
        <input
          aria-label="Enlace de la aplicación"
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
        />
      ) : (
        <button
          className="primary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopy("done");
            } catch {
              setCopy("manual");
            }
          }}
        >
          {copy === "done" ? (
            <>
              <Check />
              Enlace copiado
            </>
          ) : (
            <>
              <Copy size={18} />
              Copiar enlace
            </>
          )}
        </button>
      )}
    </>
  );
}

export function useInstall() {
  const [hidden, hide] = useState(standalone);
  const [view, show] = useState<"invite" | "guide" | null>(null);
  const [ready, setReady] = useState(!!deferred);
  useEffect(() => {
    const sync = () => {
      hide(standalone());
      setReady(!!deferred);
      if (standalone()) show(null);
    };
    sync();
    window.addEventListener("beforeinstallprompt", sync);
    window.addEventListener("appinstalled", sync);
    display.addEventListener("change", sync);
    return () => {
      window.removeEventListener("beforeinstallprompt", sync);
      window.removeEventListener("appinstalled", sync);
      display.removeEventListener("change", sync);
    };
  }, []);
  function offer() {
    if (
      !(android || apple) ||
      standalone() ||
      document.querySelector("dialog[open]")
    )
      return;
    try {
      after = Math.max(after, Number(localStorage.getItem(reminder)) || 0);
    } catch {}
    if (Date.now() < after) return;
    show("invite");
  }
  function close() {
    postpone();
    show(null);
  }
  async function start() {
    if (standalone()) return;
    const event = deferred;
    if (!event) {
      show("guide");
      return;
    }
    deferred = null;
    setReady(false);
    close();
    try {
      const result = (await event.prompt()) ?? (await event.userChoice);
      if (result?.outcome === "accepted") hide(true);
    } catch {
      if (!standalone()) show("guide");
    }
  }
  const invite = view === "invite";
  return {
    offer,
    installUI: hidden ? null : (
      <>
        {view && (
          <dialog
            className="install-sheet"
            aria-labelledby="install-title"
            onCancel={close}
            ref={(el) => {
              if (el && !el.open) el.showModal();
            }}
          >
            <div className="install-head">
              <img src="/icon-192.png" width="42" height="42" alt="" />
              <h2 id="install-title">Instalá Fútbol Rosales</h2>
              <button aria-label="Cerrar instalación" onClick={close}>
                <X size={20} />
              </button>
            </div>
            {invite ? (
              <>
                <p>
                  Tené el próximo sorteo a un toque desde la pantalla de inicio
                  de tu celular.
                </p>
                <button className="primary" onClick={start}>
                  <Download size={19} />
                  {ready ? "Instalar ahora" : "Ver cómo instalar"}
                </button>
              </>
            ) : embedded ? (
              <ExternalBrowser />
            ) : apple || android ? (
              <Tutorial />
            ) : (
              <p>
                En Chrome o Edge, buscá el ícono de instalación en la barra de
                direcciones o la opción de instalar en el menú del navegador. En
                Safari para Mac, elegí Archivo y después Añadir al Dock.
              </p>
            )}
            {!invite && ready && (
              <button className="primary" onClick={start}>
                Instalar ahora
              </button>
            )}
            <button
              className={invite || embedded || ready ? "later" : "primary"}
              onClick={close}
            >
              {invite ? "Quizás más tarde" : "Entendido"}
            </button>
          </dialog>
        )}
        <footer>
          <button onClick={start}>
            <Download size={16} />
            Instalar aplicación
          </button>
        </footer>
      </>
    ),
  };
}
