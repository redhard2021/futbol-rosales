import { createClient } from "@supabase/supabase-js";
import { createHmac } from "node:crypto";
import { loginId } from "../identity.js";

export default async function register(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const fail = (status, error) => res.status(status).json({ error });
  if (req.method !== "POST") return fail(405, "Método no permitido.");
  if (!req.headers["content-type"]?.startsWith("application/json"))
    return fail(415, "Formato inválido.");
  const { identifier, password, code } = req.body ?? {};
  if (
    typeof identifier !== "string" ||
    typeof password !== "string" ||
    typeof code !== "string"
  )
    return fail(400, "Completá los datos de registro.");
  const id = identifier.trim().toLowerCase();
  const invite = code.trim().toUpperCase();
  if (
    id.length > 160 ||
    (!/^[a-z0-9_.-]{3,32}$/.test(id) &&
      !(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id) && !id.endsWith(".invalid")))
  )
    return fail(
      400,
      "Usá un correo o un usuario de 3 a 32 caracteres sin espacios.",
    );
  if (password.length < 8 || Buffer.byteLength(password) > 72)
    return fail(
      400,
      "Usá una contraseña de al menos 8 caracteres y hasta 72 bytes.",
    );
  if (invite && !/^[A-Z]{4}$/.test(invite))
    return fail(400, "El ID debe tener cuatro letras de A a Z.");
  try {
    const token = process.env.SUPABASE_SECRET_KEY;
    const client = createClient(process.env.SUPABASE_URL, token, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const address =
      req.headers["x-vercel-forwarded-for"] ||
      req.headers["x-real-ip"] ||
      req.socket.remoteAddress;
    const client_key = createHmac("sha256", token)
      .update(String(address))
      .digest("hex");
    const { data, error } = await client.rpc("rosales_signup_check", {
      client_key,
      invitation: invite,
      identifier: id,
    });
    if (error) throw error;
    if (data === "limit")
      return fail(429, "Demasiados intentos. Probá en 15 minutos.");
    if (data === "invalid")
      return fail(
        400,
        "No encontramos ese ID de equipo. Revisá las cuatro letras.",
      );
    if (data === "taken")
      return fail(409, "Ese usuario o correo ya está registrado.");
    if (data !== "ok") throw Error();
    const result = await client.auth.admin.createUser({
      email: await loginId(id),
      password,
      email_confirm: true,
      app_metadata: { rosales_invite: invite },
    });
    if (result.error) {
      if (["email_exists", "user_already_exists"].includes(result.error.code))
        return fail(409, "Ese usuario o correo ya está registrado.");
      if (result.error.code === "weak_password")
        return fail(400, "Elegí una contraseña más segura.");
      throw result.error;
    }
    return res.status(201).json({ created: true, userId: result.data.user.id });
  } catch {
    return fail(
      503,
      "No pudimos crear la cuenta. Intentá nuevamente en unos minutos.",
    );
  }
}
