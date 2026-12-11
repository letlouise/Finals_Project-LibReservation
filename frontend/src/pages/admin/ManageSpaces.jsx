import { useState } from "react";
import api from "../../api/client";
import { errorMessage, fieldErrors } from "../../api/errors";
import { Alert, ConfirmDialog, EmptyRow, SkeletonRows, StateText } from "../../components/ui";
import { useToast } from "../../context/ToastContext";

const COLS = 7;
const EMPTY = { name: "", type: "Seat", location: "", capacity: "1" };

function SpaceRow({ space, onSaved, onDelete }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(space);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (patch, message) => {
    setBusy(true);
    setError("");
    try {
      await api.patch(`/spaces/${space.id}/`, patch);
      toast(message);
      setEditing(false);
      await onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const open = space.status === "Available";

  if (editing) {
    return (
      <tr className="bg-navy-soft/40">
        <td className="num text-muted">{space.id}</td>
        <td><input aria-label="Name" className="input h-8" value={form.name} onChange={set("name")} /></td>
        <td>
          <select aria-label="Type" className="input h-8" value={form.type} onChange={set("type")}>
            <option>Seat</option><option>Study Room</option>
          </select>
        </td>
        <td><input aria-label="Location" className="input h-8" value={form.location} onChange={set("location")} /></td>
        <td><input aria-label="Capacity" type="number" min="1" max="100" className="input h-8 w-16 text-right" value={form.capacity} onChange={set("capacity")} /></td>
        <td colSpan={2}>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" className="btn btn-sm" disabled={busy}
              onClick={() => save({ name: form.name, type: form.type, location: form.location, capacity: Number(form.capacity) }, `${form.name} saved.`)}>
              {busy ? "Saving…" : "Save"}
            </button>
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => { setForm(space); setEditing(false); setError(""); }}>Cancel</button>
          </div>
          {error && <p className="field-error" role="alert">{error}</p>}
        </td>
      </tr>
    );
  }

  return (
    <tr>
      <td className="num text-muted">{space.id}</td>
      <td className="font-medium whitespace-nowrap">{space.name}</td>
      <td className="whitespace-nowrap">{space.type}</td>
      <td className="text-muted">{space.location}</td>
      <td className="num text-right">{space.capacity}</td>
      <td>
        <StateText state={space.status} />
        {space.upcoming_count > 0 && <div className="num text-[12px] text-muted">{space.upcoming_count} upcoming</div>}
        {error && <p className="field-error" role="alert">{error}</p>}
      </td>
      <td>
        <div className="flex justify-end gap-1.5">
          <button type="button" className="btn btn-sm" disabled={busy}
            title={open ? "Mark unavailable (close to new bookings)" : "Mark available (open for booking)"}
            aria-label={`Toggle ${space.name} to ${open ? "Unavailable" : "Available"}`}
            onClick={() => save({ status: open ? "Unavailable" : "Available" }, `${space.name} is now ${open ? "unavailable" : "available"}.`)}>
            Toggle
          </button>
          <button type="button" className="btn-ghost" onClick={() => { setForm(space); setEditing(true); }} aria-label={`Edit ${space.name}`}>Edit</button>
          <button type="button" className="btn-danger" onClick={() => onDelete(space)} aria-label={`Delete ${space.name}`}>Delete</button>
        </div>
      </td>
    </tr>
  );
}

export default function ManageSpaces({ spaces, loading, loadError, reload }) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [target, setTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const add = async (e) => {
    e.preventDefault();
    setAdding(true);
    setErrors({});
    setError("");
    try {
      const { data } = await api.post("/spaces/", { ...form, capacity: Number(form.capacity) });
      toast(`${data.name} added.`);
      setForm(EMPTY);
      await reload();
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      setError(Object.values(fe)[0] || errorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    setDeleteError("");
    try {
      await api.delete(`/spaces/${target.id}/`);
      toast(`${target.name} deleted.`);
      setTarget(null);
      await reload();
    } catch (err) {
      setDeleteError(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section aria-labelledby="spaces-h">
      <h2 id="spaces-h" className="mb-3 text-[16px] font-semibold">Manage Spaces</h2>

      <form onSubmit={add} noValidate aria-label="Add a space" className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-[1.3fr_1fr_1.5fr_0.7fr_auto]">
        <input aria-label="Name" placeholder="Name" className="input" value={form.name} onChange={set("name")}
          aria-invalid={errors.name ? "true" : undefined} required />
        <select aria-label="Type" className="input" value={form.type} onChange={set("type")}>
          <option>Seat</option><option>Study Room</option>
        </select>
        <input aria-label="Location" placeholder="Location" className="input col-span-2 sm:col-span-1" value={form.location} onChange={set("location")}
          aria-invalid={errors.location ? "true" : undefined} required />
        <input aria-label="Capacity" placeholder="Capacity" type="number" min="1" max="100" className="input" value={form.capacity}
          onChange={set("capacity")} aria-invalid={errors.capacity ? "true" : undefined} />
        <button type="submit" className="btn" disabled={adding || !form.name.trim() || !form.location.trim()}>
          {adding ? "Adding…" : "Add Space"}
        </button>
      </form>
      <Alert className="mb-3">{error || loadError}</Alert>

      <div className="table-wrap">
        <table className="table min-w-[760px]">
          <caption className="sr-only">Library spaces</caption>
          <thead>
            <tr>
              <th scope="col">ID</th>
              <th scope="col">Name</th>
              <th scope="col">Type</th>
              <th scope="col">Location</th>
              <th scope="col" className="text-right">Capacity</th>
              <th scope="col">Status</th>
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {loading ? <SkeletonRows cols={COLS} rows={5} /> :
              spaces.length === 0 ? <EmptyRow cols={COLS}>No spaces yet. Add the first seat or study room above.</EmptyRow> :
                spaces.map((s) => (
                  <SpaceRow key={`${s.id}-${s.updated_at}`} space={s} onSaved={reload}
                    onDelete={(sp) => { setDeleteError(""); setTarget(sp); }} />
                ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog open={Boolean(target)} title={`Delete ${target?.name ?? "space"}?`} confirmLabel="Delete space"
        cancelLabel="Keep it" busy={deleting} onConfirm={confirmDelete} onClose={() => !deleting && setTarget(null)}>
        <p>This removes the space and its past booking history. Spaces with upcoming bookings can't be deleted; close them instead.</p>
        {deleteError && <p className="mt-3 text-bad" role="alert">{deleteError}</p>}
      </ConfirmDialog>
    </section>
  );
}
