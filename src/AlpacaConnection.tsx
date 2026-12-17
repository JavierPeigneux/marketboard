import { useState, type FormEvent } from "react";
import { LockKeyhole, Plug } from "lucide-react";
import { snapshots, type Keys } from "./market";
import { seal, unlock } from "./vault";

export function AlpacaConnection({
  keys,
  saved,
  finish,
}: {
  keys: Keys | null;
  saved: string | null;
  finish: (keys: Keys | null, saved: string | null, notice: string) => void;
}) {
  const [remember, setRemember] = useState(!!keys);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locked = !!saved && !keys;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = String(fields.get("password") ?? "");
    setBusy(true);
    setError("");
    try {
      if (!saved && remember && password !== fields.get("confirm"))
        throw Error("Las contraseñas no coinciden.");
      const credentials =
        keys ??
        (saved
          ? await unlock(saved, password)
          : {
              id: String(fields.get("id")).trim(),
              secret: String(fields.get("secret")).trim(),
            });
      if (!credentials.id.startsWith("PK") || !credentials.secret)
        throw Error("Usa una clave Paper que empiece por PK y su secreto.");
      if (!keys) {
        const check = await snapshots(["AAPL"], credentials);
        if (!check.AAPL)
          throw Error(
            "Alpaca no ha devuelto un precio de prueba. Inténtalo más tarde.",
          );
      }
      const record =
        saved ?? (remember ? await seal(credentials, password) : null);
      if (form.isConnected)
        finish(
          credentials,
          record,
          keys ? "Conexión guardada en este navegador" : "Alpaca conectada",
        );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {keys && (
        <p>
          Alpaca está conectada en esta pestaña.{" "}
          {saved
            ? "La copia cifrada se conserva al bloquear."
            : "Puedes guardar las claves activas sin volver a introducirlas."}
        </p>
      )}
      {(!keys || !saved) && (
        <form onSubmit={submit}>
          {!keys && !saved && (
            <>
              <p>
                Usa solo claves de simulación de{" "}
                <a
                  href="https://app.alpaca.markets/dashboard/overview"
                  target="_blank"
                  rel="noreferrer"
                >
                  Alpaca Paper Trading
                </a>
                . Se envían a data.alpaca.markets para leer precios IEX y SIP
                diferidos.
              </p>
              <label>
                API Key ID
                <input
                  autoComplete="off"
                  name="id"
                  placeholder="PK…"
                  required
                />
              </label>
              <label>
                Secret Key
                <input
                  type="password"
                  autoComplete="off"
                  name="secret"
                  required
                />
              </label>
              <label className="remember">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  disabled={busy}
                />
                Recordar conexión en este dispositivo
              </label>
              {!remember && (
                <p>Las claves solo se conservan en esta pestaña.</p>
              )}
            </>
          )}
          {locked && (
            <p>
              Desbloquea la conexión guardada en este navegador para actualizar
              los precios.
            </p>
          )}
          {(locked || remember) && (
            <>
              {!locked && (
                <p>
                  Guardaremos una copia cifrada en este navegador. Crea una
                  contraseña local distinta de la de Alpaca. Si la olvidas,
                  tendrás que volver a introducir las claves.
                </p>
              )}
              <label>
                Contraseña local
                <input
                  type="password"
                  name="password"
                  required
                  minLength={12}
                  placeholder={locked ? undefined : "Mínimo 12 caracteres"}
                  autoComplete={locked ? "current-password" : "new-password"}
                />
              </label>
              {!locked && (
                <label>
                  Repite la contraseña
                  <input
                    type="password"
                    name="confirm"
                    required
                    minLength={12}
                    autoComplete="new-password"
                  />
                </label>
              )}
            </>
          )}
          <button disabled={busy} className="primary">
            {locked || keys ? <LockKeyhole /> : <Plug />}
            {busy
              ? "Procesando…"
              : locked
                ? "Desbloquear Alpaca"
                : keys
                  ? "Guardar conexión"
                  : remember
                    ? "Conectar y guardar"
                    : "Conectar"}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="red">
          {error}
        </p>
      )}
      {keys && (
        <button
          className="outline"
          disabled={busy}
          onClick={() => finish(null, saved, "Alpaca desconectada")}
        >
          {saved ? "Bloquear esta pestaña" : "Desconectar"}
        </button>
      )}
      {saved && (
        <button
          className="outline"
          disabled={busy}
          onClick={() => {
            if (
              window.confirm(
                "¿Eliminar la copia cifrada de este navegador y desconectar esta pestaña? Necesitarás las claves de Alpaca para volver a conectar.",
              )
            )
              finish(null, null, "Conexión olvidada");
          }}
        >
          Olvidar conexión en este dispositivo
        </button>
      )}
    </>
  );
}
