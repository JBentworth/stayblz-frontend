import "./loadState.css";

/** Loading text, or a glass error with Try again. Last-good data stays on the page beside a failed refresh. */
export default function LoadNotice({
  loading,
  error,
  hasData,
  loadingText,
  onRetry,
}: {
  loading: boolean;
  error: string;
  hasData: boolean;
  loadingText: string;
  onRetry: () => void;
}) {
  if (loading && !hasData) return <p className="gx-load-wait" role="status">{loadingText}</p>;
  if (!error) return null;
  return (
    <div className={`gx-load gx-glass${hasData ? " is-stale" : ""}`} role="alert">
      <p>{error}</p>
      <button type="button" className="gx-load-retry" onClick={onRetry}>Try again</button>
    </div>
  );
}
