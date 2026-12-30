import { useEffect, useRef, useState, type ReactNode } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  Copy,
  History,
  LogOut,
  ShieldCheck,
  X,
  Smartphone,
  Users,
} from "lucide-react";
import { read, persist, type State } from "./model";
import { loginId } from "../identity.js";
const url = import.meta.env.VITE_PUBLIC_SUPABASE_URL;
const key = import.meta.env.VITE_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const db = url && key ? createClient(url, key) : null;
type Team = { club: number; admin: boolean; code: string | null };
export type Club = { user: string; team: Team | null };
type Row = { revision: number; payload: State };
const empty: State = { players: [], selected: [], teams: null, matches: [] };
const pendingImport = "rosales-new-team";
const device = "rosales-device-v2";
function get<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function put(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
function readDevice() {
  if (!db) return read((k) => localStorage.getItem(k));
  const data = get<State>(device) ?? empty;
  // Like localStorage.getItem, report missing fields as null. Older
  // snapshots have no size and should use the default 5v5 format.
  return read((key) => {
    const field = key.slice("rosales-".length) as keyof State;
    return JSON.stringify(data[field]) ?? null;
  });
}
export async function guestDraw(ids: string[], previous: string[]) {
  const result = await db!.rpc("rosales_draw", { ids, previous_ids: previous });
  if (result.error || !result.data)
    throw Error(
      "No se pudo sortear. Revisá la conexión o actualizá el plantel.",
    );
  return result.data as [string[], string[]];
}
function teamKey(user: string) {
  return "rosales-team-" + user;
}
function dataKey(user: string, club: number) {
  return "rosales-snapshot-" + user + "-" + club;
}
export function SessionGate({
  children,
}: {
  children: (club: Club) => ReactNode;
}) {
  const [user, identify] = useState<string | null>(db ? null : "");
  const [resolved, resolve] = useState<Club | null>(null);
  const [failed, fail] = useState(false);
  const [retry, refresh] = useState(0);
  useEffect(() => {
    if (!db) return;
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_, session) =>
      identify(session?.user.id ?? ""),
    );
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!user || !db) {
      resolve(null);
      fail(false);
      return;
    }
    let live = true;
    const client = db;
    const load = async () => {
      const { data, error } = await client.rpc("my_rosales_team").maybeSingle();
      if (!live) return;
      const team = error ? get<Team>(teamKey(user)) : (data as Team | null);
      if (!team) {
        fail(true);
        return;
      }
      if (!error) put(teamKey(user), team);
      resolve({ user, team });
    };
    fail(false);
    void load();
    return () => {
      live = false;
    };
  }, [user, retry]);
  if (user === "") return children({ user: "", team: null });
  if (user && resolved?.user === user) return children(resolved);
  return (
    <div className="shell">
      <header />
      <main>
        <section>
          {failed ? (
            <>
              <p>No pudimos cargar tu equipo. Revisá la conexión.</p>
              <button className="primary" onClick={() => refresh((n) => n + 1)}>
                Reintentar
              </button>
              <button onClick={() => db?.auth.signOut({ scope: "local" })}>
                Salir
              </button>
            </>
          ) : (
            <p>Abriendo Fútbol Rosales…</p>
          )}
        </section>
      </main>
    </div>
  );
}
export function useClub({ user, team }: Club) {
  const [local] = useState(() => readDevice());
  const cloud = !!team;
  const cache = team ? dataKey(user, team.club) : device;
  const [row, replace] = useState<Row>(() =>
    team
      ? (get<Row>(cache) ?? { revision: 0, payload: empty })
      : { revision: 0, payload: local.state },
  );
  const [warning, warn] = useState(!cloud && local.error);
  const [online, connect] = useState(false);
  const [busy, wait] = useState(false);
  const [problem, report] = useState("");
  const saving = useRef(false);
  const latest = useRef(row.revision);
  const table = team?.admin ? "rosales" : "rosales_guest";
  const editable = !team || !!(team.admin && online && row.revision);
  function accept(data: Row) {
    if (data.revision < latest.current) return;
    latest.current = data.revision;
    replace(data);
    connect(true);
    // Never persist private ratings in shared-mode caches.
    const sanitized = JSON.parse(
      JSON.stringify(data, (key, v) => (key === "rating" ? undefined : v)),
    );
    warn(
      !put(cache, { revision: sanitized.revision, payload: sanitized.payload }),
    );
  }
  function saveLocal(next: State) {
    if (local.error) return false;
    if (db) return put(device, next);
    try {
      persist(next, (key, value) => localStorage.setItem(key, value));
      return true;
    } catch {
      return false;
    }
  }
  useEffect(() => {
    if (!team || !db) {
      if (!db) warn(!saveLocal(local.state));
      return;
    }
    const client = db,
      id = team.club;
    let live = true;
    async function refresh() {
      if (document.hidden) return;
      const { data, error } = await client
        .from(table)
        .select()
        .eq("id", id)
        .single();
      if (!live) return;
      if (error || !data) connect(false);
      else accept(data as Row);
    }
    const channel = client
      .channel("partido-" + table + "-" + id)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table, filter: "id=eq." + id },
        (ev) => {
          if (live && ev.new.id === id) accept(ev.new as Row);
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void refresh();
      });
    const offline = () => connect(false);
    window.addEventListener("offline", offline);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    const timer = setInterval(refresh, 60000);
    void refresh();
    return () => {
      live = false;
      void client.removeChannel(channel);
      clearInterval(timer);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [team?.club, table]);
  async function set(next: State) {
    if (!team || !db) {
      replace({ revision: 0, payload: next });
      warn(!saveLocal(next));
      return true;
    }
    if (!editable || saving.current) return false;
    saving.current = true;
    wait(true);
    report("");
    try {
      const { data, error } = await db
        .from("rosales")
        .update({ payload: next })
        .eq("id", team.club)
        .eq("revision", row.revision)
        .select()
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        const latest = await db
          .from("rosales")
          .select()
          .eq("id", team.club)
          .single();
        if (latest.data) accept(latest.data as Row);
        report(
          "No se guardó. Revisá la versión actual y tus permisos antes de reintentar.",
        );
        return false;
      }
      accept(data as Row);
      return true;
    } catch {
      report(
        "No se pudo confirmar el cambio. Revisá la conexión y recargá la página.",
      );
      return false;
    } finally {
      saving.current = false;
      wait(false);
    }
  }
  const [promptImport, prompt] = useState(() => {
    try {
      return !!team?.admin && sessionStorage.getItem(pendingImport) === user;
    } catch {
      return false;
    }
  });
  const { players, matches } = local.state;
  const canImport =
    team &&
    editable &&
    row.revision === 1 &&
    !local.error &&
    !row.payload.players.length &&
    !row.payload.matches.length &&
    (players.length > 0 || matches.length > 0);
  function dismissImport() {
    prompt(false);
    try {
      if (sessionStorage.getItem(pendingImport) === user)
        sessionStorage.removeItem(pendingImport);
    } catch {}
  }
  useEffect(() => {
    if (promptImport && online && !canImport) dismissImport();
  }, [promptImport, online, canImport]);
  return {
    s: row.payload,
    shared: cloud,
    guest: !!team && !team.admin,
    online,
    set,
    warning,
    editable,
    busy,
    problem,
    revision: row.revision,
    account: db && (
      <>
        <Access
          team={team}
          busy={busy}
          online={online}
          loaded={!!row.revision}
          user={user}
          importLocal={canImport ? () => prompt(true) : undefined}
        />
        {promptImport && canImport && (
          <dialog
            className="auth import-data"
            aria-labelledby="import-title"
            ref={(el) => {
              if (el && !el.open) el.showModal();
            }}
            onCancel={(e) => {
              e.preventDefault();
              if (!busy) dismissImport();
            }}
          >
            <div className="row">
              <Smartphone />
              <h2 id="import-title">Encontramos datos en este dispositivo</h2>
            </div>
            <div className="import-counts">
              <span>
                <Users size={19} />
                {players.length}{" "}
                {players.length === 1 ? "jugador" : "jugadores"}
              </span>
              <span>
                <History size={19} />
                {matches.length} {matches.length === 1 ? "partido" : "partidos"}
              </span>
            </div>
            <p>
              ¿Querés copiar tus datos al equipo <strong>{team.code}</strong>{" "}
              para acceder desde otros dispositivos?
            </p>
            <small>
              Se incluyen los puntajes, el formato y el sorteo actual, si lo
              hay. La copia local se conserva.
            </small>
            {problem && <p role="alert">{problem}</p>}
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                if (await set(local.state)) dismissImport();
              }}
            >
              {busy ? "Importando…" : "Sí, importar mis datos"}
            </button>
            <button className="switch" disabled={busy} onClick={dismissImport}>
              Empezar desde cero
            </button>
          </dialog>
        )}
      </>
    ),
  };
}
function Access({
  team,
  user,
  busy,
  online,
  loaded,
  importLocal,
}: {
  team: Team | null;
  user: string;
  busy: boolean;
  online: boolean;
  loaded: boolean;
  importLocal?: () => void;
}) {
  const [mode, show] = useState<"login" | "register" | null>(null);
  const [message, feedback] = useState("");
  const [sending, send] = useState(false);
  const [code, change] = useState("");
  const [copied, copy] = useState(false);
  const register = mode === "register";
  function switchTo(next: typeof mode) {
    show(next);
    feedback("");
    change("");
  }
  if (team)
    return (
      <div className="access team-access">
        <span>
          <ShieldCheck size={16} />
          {team.admin ? "Admin" : "Miembro"}
          {busy
            ? " · Guardando…"
            : !online
              ? loaded
                ? " · Sin conexión"
                : " · Cargando…"
              : ""}
        </span>
        {team.code && (
          <button
            aria-label="Copiar ID de equipo"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(team.code!);
                copy(true);
                setTimeout(() => copy(false), 2000);
              } catch {
                window.prompt("ID de equipo", team.code!);
              }
            }}
          >
            <Copy size={14} />
            {copied ? "Copiado" : "ID " + team.code}
          </button>
        )}
        {importLocal && (
          <button disabled={busy} onClick={importLocal}>
            Importar
          </button>
        )}
        <button
          disabled={busy}
          onClick={async () => {
            const { error } = await db!.auth.signOut({ scope: "local" });
            if (error) {
              alert("No se pudo cerrar la sesión. Revisá la conexión.");
              return;
            }
            try {
              localStorage.removeItem(teamKey(user));
              localStorage.removeItem(dataKey(user, team.club));
            } catch {}
          }}
        >
          <LogOut size={15} />
          Salir
        </button>
      </div>
    );
  return (
    <>
      <div className="access local-access">
        <span>
          <Smartphone size={16} />
          Modo local
        </span>
        <button onClick={() => switchTo("login")}>Ingresar</button>
        <button className="outline" onClick={() => switchTo("register")}>
          Registrarme
        </button>
      </div>
      {mode && (
        <dialog
          className="auth"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={(e) => {
            if (sending) e.preventDefault();
            else switchTo(null);
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const identifier = String(form.get("email")).trim().toLowerCase();
              const password = String(form.get("password"));

              send(true);
              feedback("");
              try {
                const email = await loginId(identifier);
                if (register) {
                  const res = await fetch("/api/register", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ identifier, password, code }),
                  });
                  if (!res.ok) {
                    feedback(
                      (await res.json()).error || "No pudimos crear tu cuenta.",
                    );
                    return;
                  }
                  if (!code) {
                    const { userId } = await res.json();
                    try {
                      if (userId) sessionStorage.setItem(pendingImport, userId);
                    } catch {
                      // Manual import remains available without session storage.
                    }
                  }
                }
                let { error } = await db!.auth.signInWithPassword({
                  email,
                  password,
                });
                if (
                  error &&
                  identifier.includes("@") &&
                  !identifier.endsWith(".invalid") &&
                  !register
                )
                  ({ error } = await db!.auth.signInWithPassword({
                    email: identifier,
                    password,
                  }));
                if (error)
                  feedback(
                    register
                      ? "Cuenta creada. Probá ingresar con tus datos."
                      : "Revisá el usuario o correo y la contraseña.",
                  );
              } catch {
                feedback("Revisá tu conexión y volvé a intentar.");
              } finally {
                send(false);
              }
            }}
          >
            <div className="row">
              <Users />
              <h2>{register ? "Crear cuenta" : "Ingresar"}</h2>
              <button
                type="button"
                disabled={sending}
                aria-label="Cerrar"
                onClick={() => switchTo(null)}
              >
                <X />
              </button>
            </div>
            <input
              required
              type="text"
              disabled={sending}
              autoCapitalize="none"
              spellCheck={false}
              name="email"
              autoComplete="username"
              placeholder="Usuario o correo electrónico"
            />
            <input
              required
              type="password"
              disabled={sending}
              name="password"
              minLength={register ? 8 : 1}
              autoComplete={register ? "new-password" : "current-password"}
              placeholder={
                register ? "Contraseña · mínimo 8 caracteres" : "Contraseña"
              }
            />
            {register && (
              <>
                <label>
                  ID de equipo <small>Opcional</small>
                  <input
                    name="code"
                    autoComplete="off"
                    disabled={sending}
                    placeholder="4 letras"
                    pattern="[A-Z]{4}"
                    maxLength={4}
                    value={code}
                    onChange={(e) =>
                      change(e.target.value.trim().toUpperCase())
                    }
                  />
                </label>
                <p>
                  {code
                    ? "Vas a entrar como miembro del equipo."
                    : "Dejalo vacío para crear un equipo nuevo como administrador."}
                </p>
                <small>
                  El correo solo sirve como usuario. No se envían mensajes de
                  recuperación.
                </small>
              </>
            )}
            {message && <p role="alert">{message}</p>}
            <button className="primary" disabled={sending}>
              {sending
                ? "Un momento…"
                : register
                  ? code
                    ? "Unirme al equipo"
                    : "Crear equipo"
                  : "Ingresar"}
            </button>
            <button
              className="switch"
              type="button"
              disabled={sending}
              onClick={() => switchTo(register ? "login" : "register")}
            >
              {register ? "Ya tengo cuenta" : "Crear una cuenta"}
            </button>
          </form>
        </dialog>
      )}
    </>
  );
}
