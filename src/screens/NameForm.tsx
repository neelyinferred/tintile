import { useState, type FormEvent } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { secret } from "../lib/identity";
import { errorMessage } from "../lib/errors";

export function NameForm({ initial = "", submitLabel, onDone }: { initial?: string; submitLabel: string; onDone?: () => void }) {
  const setName = useMutation(api.guests.setName);
  const [name, setNameInput] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await setName({ secret, name });
      onDone?.();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="name-form" onSubmit={submit}>
      <label htmlFor="name">Your name</label>
      <input id="name" autoFocus maxLength={20} value={name} onChange={(e) => setNameInput(e.target.value)} placeholder="e.g. Sam" autoComplete="nickname" />
      {error && <p className="error">{error}</p>}
      <button className="btn primary" disabled={busy || !name.trim()}>{submitLabel}</button>
    </form>
  );
}
