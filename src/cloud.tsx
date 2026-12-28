import { useState, useEffect, useRef } from "react";
import { createClient, type Session } from "@supabase/supabase-js";
import { read, persist, type State } from "./model";
import { LogIn, LogOut, ShieldCheck, X } from "lucide-react";
const url = import.meta.env.VITE_PUBLIC_SUPABASE_URL;
const key = import.meta.env.VITE_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const db = url && key ? createClient(url, key) : null;
export const shared = !!db;
type Row = { privileged?: boolean; revision: number; payload: State };
const empty: State = { players: [], selected: [], teams: null, matches: [] };
const cache = "rosales-cloud-v1";
function safeCopy(row: Row): Row {
  return JSON.parse(
    JSON.stringify(row, (key, v) =>
      key === "rating" || key === "privileged" ? undefined : v,
    ),
  );
}
export async function guestDraw(ids: string[], previous: string[]) {
  const result = await db!.rpc("rosales_draw", { ids, previous_ids: previous });
  if (result.error || !result.data)
    throw Error(
      "No se pudo sortear. Revisá la conexión o actualizá el plantel.",
    );
  return result.data as [string[], string[]];
}
function cached(): Row {
  try {
    const data = JSON.parse(localStorage.getItem(cache) || "null");
    if (data?.payload?.players) {
      const safe = safeCopy(data);
      localStorage.setItem(cache, JSON.stringify(safe));
      return safe;
    }
  } catch {}
  return { revision: 0, payload: empty };
}
export function useClub() {
  const [legacy] = useState(() => read((k) => localStorage.getItem(k)));
  const [row, replace] = useState<Row>(() =>
    db ? cached() : { revision: 0, payload: legacy.state },
  );
  const [warning, warn] = useState(!db && legacy.error);
  const [session, auth] = useState<Session | null>(null);
  const [online, connect] = useState(false);
  const [busy, wait] = useState(false);
  const [problem, report] = useState("");
  const saving = useRef(false);
  const latest = useRef(row.revision);
  const admin = session?.user.app_metadata.rosales === "admin";
  const table = admin ? "rosales" : "rosales_guest";
  const editable = !db || !!(online && admin && row.revision && row.privileged);
  const visible = db && !editable && row.privileged ? safeCopy(row) : row;
  function accept(data: Row) {
    if (data.revision < latest.current) return;
    latest.current = data.revision;
    replace({ ...data, privileged: admin });
    connect(true);
    try {
      localStorage.setItem(cache, JSON.stringify(safeCopy(data)));
      warn(false);
    } catch {
      warn(true);
    }
  }
  useEffect(() => {
    if (!db) {
      if (!legacy.error)
        try {
          persist(row.payload, (k, v) => localStorage.setItem(k, v));
        } catch {
          warn(true);
        }
      return;
    }
    const client = db;

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_, session) => auth(session));
    return () => subscription.unsubscribe();
  }, [legacy]);
  useEffect(() => {
    if (!db) return;
    const client = db;
    let live = true;
    async function refresh() {
      if (document.hidden) return;
      const { data, error } = await client
        .from(table)
        .select()
        .eq("id", 1)
        .single();
      if (!live) return;
      if (error || !data) connect(false);
      else accept(data as Row);
    }
    const channel = client
      .channel("partido-" + table)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table },
        (ev) => {
          if (live) accept(ev.new as Row);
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
  }, [table]);
  async function set(next: State) {
    if (!db) {
      replace({ revision: 0, payload: next });
      if (!legacy.error)
        try {
          persist(next, (k, v) => localStorage.setItem(k, v));
        } catch {
          warn(true);
        }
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
        .eq("id", 1)
        .eq("revision", row.revision)
        .select()
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        const latest = await db.from("rosales").select().eq("id", 1).single();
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
  let canImport = false;
  try {
    canImport = !!(
      db &&
      editable &&
      row.revision === 1 &&
      !legacy.error &&
      localStorage.getItem("rosales-players")
    );
  } catch {}
  return {
    s: visible.payload,
    guest: !!db && !admin,
    online,
    set,
    warning,
    editable,
    busy,
    problem,
    revision: row.revision,
    account: db && (
      <Access
        admin={admin}
        online={online}
        loaded={!!row.revision}
        busy={busy}
        importLocal={
          canImport
            ? () => {
                if (
                  confirm(
                    "¿Publicar los datos de este dispositivo para todos los invitados? Se reemplazará el plantel inicial y se compartirán nombres, puntajes y resultados.",
                  )
                )
                  void set(legacy.state);
              }
            : undefined
        }
      />
    ),
  };
}
function loginEmail(value: string) {
  const text = value.trim().toLowerCase();
  return text.includes("@") ? text : text + "@usuarios.rosales.invalid";
}
function Access({
  admin,
  online,
  loaded,
  busy,
  importLocal,
}: {
  admin: boolean;
  online: boolean;
  loaded: boolean;
  busy: boolean;
  importLocal?: () => void;
}) {
  const [login, show] = useState(false);
  const [message, feedback] = useState("");
  const [sending, send] = useState(false);
  return (
    <>
      <div className="access">
        <span>
          <ShieldCheck size={16} />
          {admin ? "Administrador" : "Invitado"} ·{" "}
          {busy
            ? "Guardando…"
            : online
              ? "En línea"
              : loaded
                ? "Copia local"
                : "Conectando…"}
        </span>
        {importLocal && (
          <button
            disabled={busy}
            onClick={importLocal}
            title="Importar datos de este dispositivo"
          >
            Importar
          </button>
        )}
        <button
          onClick={async () => {
            if (admin) {
              await db!.auth.signOut({ scope: "local" });
            } else {
              feedback("");
              show(true);
            }
          }}
        >
          {admin ? <LogOut size={16} /> : <LogIn size={16} />}
          {admin ? "Salir" : "Administrar"}
        </button>
      </div>
      {login && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => show(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              send(true);
              const { data, error } = await db!.auth.signInWithPassword({
                email: loginEmail(String(form.get("email"))),
                password: String(form.get("password")),
              });
              send(false);
              if (error || data.user?.app_metadata.rosales !== "admin") {
                feedback("No se pudo validar el acceso de administrador.");
                if (data.session) await db!.auth.signOut({ scope: "local" });
                return;
              }
              show(false);
            }}
          >
            <div className="row">
              <h2>Administración</h2>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => show(false)}
              >
                <X />
              </button>
            </div>
            <input
              required
              type="text"
              autoCapitalize="none"
              spellCheck={false}
              name="email"
              autoComplete="username"
              placeholder="Usuario o correo electrónico"
            />
            <input
              required
              type="password"
              name="password"
              autoComplete="current-password"
              placeholder="Contraseña"
            />
            {message && <p role="alert">{message}</p>}
            <button className="primary" disabled={sending}>
              {sending ? "Validando…" : "Ingresar"}
            </button>
          </form>
        </dialog>
      )}
    </>
  );
}
