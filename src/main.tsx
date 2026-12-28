import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Users,
  Shuffle,
  Plus,
  Trash2,
  Share2,
  Save,
  RotateCcw,
  CalendarDays,
  Scale,
  User,
  Shirt,
  Search,
  EllipsisVertical,
  Trophy,
  ChartColumnIncreasing,
  ChevronDown,
  Check,
  X,
  Download,
} from "lucide-react";
import {
  balanced,
  called,
  result,
  stats,
  total,
  update,
  type Player,
  type Teams,
  type Match,
} from "./model";
import "./style.css";
import { watchUpdates } from "./updates";
import { shared, useClub } from "./cloud";

const tabs = [
  ["Sorteo", Shuffle],
  ["Jugadores", Users],
  ["Historial", CalendarDays],
] as const;
type Tab = (typeof tabs)[number][0];
const uid = () => crypto.randomUUID?.() ?? Date.now() + "-" + Math.random();
const norm = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
function dateText(date: string) {
  const d = new Date(date + "T12:00:00");
  if (isNaN(+d)) return date;
  const text = d
    .toLocaleDateString("es-AR", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    })
    .replace(/[.,]/g, "")
    .replace(/ de /g, " ");
  return text[0].toUpperCase() + text.slice(1);
}
function TeamCards({ teams }: { teams: Teams }) {
  return (
    <>
      {teams.map((team, i) => (
        <section key={i} className={"team " + (i ? "red" : "blue")}>
          <div className="row">
            <Shirt size={31} fill="currentColor" />
            <h2>Equipo {i ? "B" : "A"}</h2>
            <b className="pill">{total(team)} pts</b>
          </div>
          <div className="lineup">
            {[...team]
              .sort((a, b) => b.rating - a.rating)
              .map((p) => (
                <div key={p.id}>
                  <span className="avatar">
                    <User fill="white" size={19} />
                  </span>
                  <strong>{p.name}</strong>({p.rating})
                </div>
              ))}
          </div>
        </section>
      ))}
    </>
  );
}
function History({ matches }: { matches: Match[] }) {
  return (
    <>
      <section>
        <div className="row">
          <CalendarDays size={34} />
          <div>
            <h2>Historial de partidos</h2>Resultados, equipos y detalle
          </div>
        </div>
        {!matches.length && (
          <p>Cuando guardes un resultado, vas a verlo acá.</p>
        )}
        {matches.map((m) => (
          <details key={m.id}>
            <summary>
              <div className="row">
                <Trophy size={19} />
                {dateText(m.date)}
                <small className="pill">
                  Dif. {Math.abs(m.goalsA - m.goalsB)}
                </small>
                <ChevronDown size={17} />
              </div>
              <div className="score">
                <span className="blue">
                  <Shirt fill="currentColor" /> A
                </span>
                {m.goalsA} - {m.goalsB}
                <span className="red">
                  B <Shirt fill="currentColor" />
                </span>
              </div>
            </summary>
            <TeamCards teams={[m.a, m.b]} />
          </details>
        ))}
      </section>
      <section className="stats">
        <div className="row">
          <ChartColumnIncreasing />
          <h2>Estadísticas</h2>
        </div>
        <div>
          {stats(matches).map((n, i) => (
            <div key={i}>
              <b>{n}</b>
              {["Partidos", "Victorias A", "Victorias B", "Empates"][i]}
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
function Rating({
  p,
  change,
}: {
  p: Player;
  change: (rating: number) => void;
}) {
  return (
    <select
      aria-label={"Puntaje de " + p.name}
      value={p.rating}
      onChange={(e) => change(+e.target.value)}
    >
      {Array.from({ length: 10 }, (_, i) => (
        <option key={i}>{i + 1}</option>
      ))}
    </select>
  );
}
function App() {
  const { s, set, warning, editable, busy, problem, account, revision } =
    useClub();
  const { players, selected, teams, matches } = s;
  const [tab, go] = useState<Tab>("Sorteo");
  const [search, filter] = useState("");
  const [edit, open] = useState<Player | null>(null);
  const [goals, score] = useState(["", ""]);
  const [notice, tell] = useState("");
  const [install, promptInstall] = useState<
    (Event & { prompt: () => Promise<void> }) | null
  >(null);
  const [guide, showGuide] = useState(false);
  useEffect(() => {
    open(null);
    score(["", ""]);
  }, [revision, editable]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => tell(""), 3200);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const listen = (e: Event) => {
      if ("prompt" in e) {
        e.preventDefault();
        promptInstall(e as Event & { prompt: () => Promise<void> });
      }
    };
    window.addEventListener("beforeinstallprompt", listen);
    return () => window.removeEventListener("beforeinstallprompt", listen);
  }, []);
  function navigate(t: Tab) {
    go(t);
    filter("");
    window.scrollTo(0, 0);
  }
  function modify(ps: Player[], ids = selected) {
    const next = update(s, ps, ids);
    if (teams && !next.teams) {
      score(["", ""]);
      tell("Cambió la convocatoria. Volvé a sortear.");
    }
    set(next);
  }
  function toggle(id: string) {
    if (!selected.includes(id) && selected.length === 10)
      return tell("Desmarcá a alguien antes de sumar otro jugador.");
    modify(
      players,
      selected.includes(id)
        ? selected.filter((x) => x !== id)
        : [...selected, id],
    );
  }
  function shuffle() {
    set({ ...s, teams: balanced(called(s), teams) });
    score(["", ""]);
  }
  async function share() {
    if (!teams) return;
    const text = [
      "⚽ Fútbol Rosales",
      ...teams.map(
        (t, i) =>
          (i ? "🔴 Equipo B" : "🔵 Equipo A") +
          " (" +
          total(t) +
          " pts): " +
          t.map((p) => p.name).join(", "),
      ),
    ].join("\n");
    try {
      if (navigator.share) return await navigator.share({ text });
      await navigator.clipboard.writeText(text);
      tell("Equipos copiados");
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        window.prompt("Copiá los equipos", text);
    }
  }
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  const filtered = players.filter((p) => norm(p.name).includes(norm(search)));
  const diff = teams ? Math.abs(total(teams[0]) - total(teams[1])) : 0;
  const duplicate =
    edit &&
    players.some((p) => p.id !== edit.id && norm(p.name) === norm(edit.name));
  return (
    <div
      className="shell"
      data-update-blocked={
        busy ||
        !!problem ||
        warning ||
        !!edit ||
        goals.some(Boolean) ||
        !!search
      }
    >
      <header>
        <h1>Fútbol Rosales</h1>
      </header>
      <nav>
        {tabs.map(([t, Icon]) => (
          <button key={t} aria-pressed={tab === t} onClick={() => navigate(t)}>
            <Icon size={20} />
            {t}
          </button>
        ))}
      </nav>
      <main>
        {account}
        {problem && <p role="alert">{problem}</p>}
        {shared && !revision && (
          <p>Buscando el plantel compartido. Si tarda, revisá tu conexión.</p>
        )}
        {warning && (
          <p role="alert">
            No se pueden guardar cambios en este navegador. Revisá el
            almacenamiento antes de cerrar.
          </p>
        )}
        {(!shared || revision > 0) && tab === "Sorteo" && (
          <>
            <section className="today">
              <div className="row">
                <CalendarDays size={34} />
                <div>
                  <h2>Partido de hoy</h2>
                  {dateText(today)}
                </div>
                <b className="pill">5 vs 5</b>
              </div>
              <div className="row">
                <Users size={29} fill="currentColor" />
                <strong>
                  {selected.length === 10
                    ? "10 jugadores"
                    : selected.length + " de 10 jugadores"}
                </strong>
                <button
                  className="outline"
                  onClick={() => navigate("Jugadores")}
                >
                  {editable ? "Editar" : "Ver plantel"}
                </button>
              </div>
            </section>
            {editable ? (
              <button
                className="primary draw"
                disabled={busy || selected.length !== 10}
                onClick={shuffle}
              >
                <Shuffle size={31} />
                Sortear equipos
              </button>
            ) : (
              !teams && <section>Todavía no hay equipos sorteados.</section>
            )}
            {teams && (
              <>
                <TeamCards teams={teams} />
                <section className="balance">
                  <Scale size={34} />
                  <div>
                    <strong>
                      Diferencia: {diff} {diff === 1 ? "punto" : "puntos"}
                    </strong>
                    <br />
                    Promedios:{" "}
                    {teams
                      .map((t) => (total(t) / 5).toFixed(1).replace(".", ","))
                      .join(" vs ")}
                  </div>
                </section>
                <div className="actions">
                  {editable && (
                    <button disabled={busy} onClick={shuffle}>
                      <RotateCcw size={21} />
                      Volver a sortear
                    </button>
                  )}
                  <button className="outline" onClick={share}>
                    <Share2 size={20} />
                    Compartir
                  </button>
                </div>
                {editable && (
                  <section>
                    <h2>Registrar resultado</h2>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (
                          !(await set(
                            result(s, goals[0], goals[1], uid(), today),
                          ))
                        )
                          return;
                        score(["", ""]);
                        navigate("Historial");
                      }}
                    >
                      <div className="score">
                        {goals.map((g, i) => (
                          <label className={i ? "red" : "blue"} key={i}>
                            Equipo {i ? "B" : "A"}
                            <input
                              inputMode="numeric"
                              placeholder="–"
                              required
                              pattern="[0-9]{1,2}"
                              maxLength={2}
                              value={g}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (/^\d{0,2}$/.test(val))
                                  score(i ? [goals[0], val] : [val, goals[1]]);
                              }}
                            />
                          </label>
                        ))}
                      </div>
                      <button
                        className="primary"
                        disabled={busy || goals.includes("")}
                      >
                        <Save size={18} />
                        Guardar partido
                      </button>
                    </form>
                  </section>
                )}
              </>
            )}
          </>
        )}
        {tab === "Jugadores" && (
          <section className="players">
            <div className="row">
              <Users fill="currentColor" />
              <h2>Jugadores ({players.length})</h2>
              {editable && (
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => open({ id: "", name: "", rating: 7 })}
                >
                  <Plus size={17} />
                  Agregar
                </button>
              )}
            </div>
            <p>
              {editable
                ? "Editá puntajes y elegí quiénes vienen"
                : "Convocados"}{" "}
              · {selected.length}/10
            </p>
            <label className="search">
              <Search size={19} />
              <input
                type="search"
                placeholder="Buscar jugador..."
                value={search}
                onChange={(e) => filter(e.target.value)}
              />
            </label>
            {filtered.map((p) => (
              <div key={p.id} className="player">
                <label>
                  <input
                    type="checkbox"
                    disabled={!editable || busy}
                    checked={selected.includes(p.id)}
                    onChange={() => toggle(p.id)}
                  />
                  <span aria-hidden className="avatar">
                    {p.name[0].toUpperCase()}
                  </span>
                  {p.name}
                </label>
                {editable ? (
                  <fieldset disabled={busy}>
                    <Rating
                      p={p}
                      change={(rating) =>
                        modify(
                          players.map((x) =>
                            x.id === p.id ? { ...p, rating } : x,
                          ),
                        )
                      }
                    />
                    <button
                      aria-label={"Editar " + p.name}
                      onClick={() => open(p)}
                    >
                      <EllipsisVertical size={20} />
                    </button>
                  </fieldset>
                ) : (
                  <b className="pill">{p.rating} pts</b>
                )}
              </div>
            ))}
            {!filtered.length && <p>Sin jugadores para mostrar.</p>}
            <button className="outline wide" onClick={() => navigate("Sorteo")}>
              <Check size={18} />
              Listo · {selected.length}/10
            </button>
          </section>
        )}
        {tab === "Historial" && <History matches={matches} />}
      </main>
      {edit && editable && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => open(null)}
          aria-label="Jugador"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!edit.name.trim() || duplicate) return;
              const p = {
                ...edit,
                name: edit.name.trim(),
                id: edit.id || uid(),
              };
              modify(
                edit.id
                  ? players.map((x) => (x.id === p.id ? p : x))
                  : [...players, p],
              );
              open(null);
              filter("");
            }}
          >
            <div className="row">
              <h2>{edit.id ? "Editar jugador" : "Agregar jugador"}</h2>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => open(null)}
              >
                <X />
              </button>
            </div>
            <input
              aria-label="Nombre"
              placeholder="Nombre"
              required
              maxLength={32}
              value={edit.name}
              onChange={(e) => open({ ...edit, name: e.target.value })}
            />
            {duplicate && (
              <p>Ya hay un jugador con ese nombre. Usá un apodo.</p>
            )}
            <div className="row">
              Puntaje{" "}
              <Rating p={edit} change={(rating) => open({ ...edit, rating })} />
            </div>
            <button
              className="primary"
              disabled={!edit.name.trim() || !!duplicate}
            >
              Guardar
            </button>
            {edit.id && (
              <button
                className="remove"
                type="button"
                onClick={() => {
                  if (confirm("¿Eliminar a " + edit.name + " del plantel?")) {
                    modify(players.filter((x) => x.id !== edit.id));
                    open(null);
                  }
                }}
              >
                <Trash2 size={17} />
                Eliminar jugador
              </button>
            )}
          </form>
        </dialog>
      )}
      {notice && <div role="status">{notice}</div>}
      {guide && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => showGuide(false)}
        >
          <h2>Instalar Fútbol Rosales</h2>
          <p>
            <b>iPhone o iPad</b>
            <br />
            Abrí el sitio en Safari, tocá Compartir y elegí Agregar a inicio.
            Activá Abrir como app web si aparece esa opción.
          </p>
          <p>
            <b>Android</b>
            <br />
            En el menú de Chrome, elegí Agregar a la pantalla principal y luego
            Instalar.
          </p>
          <p>
            Necesitás conexión la primera vez.{" "}
            {shared
              ? "Podés consultar la última copia sin conexión. Para editar necesitás internet."
              : "Los datos se guardan en este dispositivo."}
          </p>
          <button className="primary" onClick={() => showGuide(false)}>
            Entendido
          </button>
        </dialog>
      )}
      <footer>
        <button
          onClick={async () => {
            if (install) {
              await install.prompt();
              promptInstall(null);
            } else showGuide(true);
          }}
        >
          <Download size={16} />
          Instalar aplicación
        </button>
      </footer>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  watchUpdates().catch(console.error);
