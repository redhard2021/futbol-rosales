// An email-shaped handle is not proof of mailbox ownership.
// Only synthetic addresses are auto-confirmed. Existing logins keep their original address.
export async function loginId(value) {
  const id = value.trim().toLowerCase();
  if (!id.includes("@")) return id + "@usuarios.rosales.invalid";
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id)),
  );
  return (
    Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("") +
    "@cuentas.rosales.invalid"
  );
}
