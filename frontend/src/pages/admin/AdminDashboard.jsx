import { useCallback, useEffect, useState } from "react";
import api from "../../api/client";
import { errorMessage } from "../../api/errors";
import { Card } from "../../components/ui";
import AdminNav from "./AdminNav";
import AllReservations from "./AllReservations";
import ManageSpaces from "./ManageSpaces";

export default function AdminDashboard() {
  const [spaces, setSpaces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // Bumped when a reservation is cancelled so space booking counts refresh.
  const [version, setVersion] = useState(0);

  const loadSpaces = useCallback(async () => {
    try {
      const { data } = await api.get("/spaces/");
      setSpaces(data);
      setError("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadSpaces(); }, [loadSpaces, version]);

  return (
    <Card title="Admin Dashboard" titleId="admin-title" wide>
      <AdminNav />
      <ManageSpaces spaces={spaces} loading={loading} loadError={error} reload={loadSpaces} />
      <AllReservations spaces={spaces} onChanged={() => setVersion((v) => v + 1)} />
    </Card>
  );
}
