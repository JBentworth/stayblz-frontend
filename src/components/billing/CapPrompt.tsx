import { Link } from "react-router-dom";

export default function CapPrompt({ message }: { message: string }) {
  return (
    <div className="bl-card gx-glass bl-cap" role="alert">
      <h2>This month's limit is reached</h2>
      <p>{message}</p>
      <Link className="btn btn-primary" to="/billing/plans">
        See plans
      </Link>
    </div>
  );
}
