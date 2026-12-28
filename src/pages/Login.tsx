import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import AuthLayout from "../components/auth/AuthLayout";
import AuthForm from "../components/auth/AuthForm";
import SignupPitch from "../components/auth/SignupPitch";
import { allowedDestination } from "../authDestination";
import { googleProblemText } from "../components/auth/providers";
import { attributionSearch } from "../share/links";

/**
 * Signed-out log in (/login) and sign up (/signup). The home address (/) is the public landing.
 * Signed-in visitors never see these pages (App.tsx sends them to /dashboard).
 */
export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as { destination?: unknown; intent?: unknown; passwordChanged?: unknown } | null;
  const mode = location.pathname === "/signup" ? "signup" : "login";
  const queryReturn = new URLSearchParams(location.search).get("returnTo") ?? "";
  const destination = allowedDestination(state?.destination)
    ? (state!.destination as string)
    : allowedDestination(queryReturn)
      ? queryReturn
      : "/dashboard";
  const intent = typeof state?.intent === "string" ? state.intent.slice(0, 150) : "";
  const [googleProblem] = useState(() => {
    const params = new URLSearchParams(location.search);
    return params.get("google") === "error" ? googleProblemText(params.get("reason") ?? "") : "";
  });
  useEffect(() => {
    if (!googleProblem) return;
    const params = new URLSearchParams(location.search);
    if (params.get("google") !== "error") return;
    params.delete("google");
    params.delete("reason");
    const search = params.toString();
    navigate({ pathname: location.pathname, search: search ? `?${search}` : "" }, { replace: true, state: location.state });
  }, [googleProblem, location.pathname, location.search, location.state, navigate]);
  const [showHero, setShowHero] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 881px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 881px)");
    const sync = () => setShowHero(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  return (
    <AuthLayout>
      <div className="au-split gx-glass">
        <aside className="au-visual">
          {showHero ? <img src="/images/racing-editorial.jpg" alt="" fetchPriority="high" /> : null}
          <div className="au-visual-copy">
            <SignupPitch variant="panel" />
          </div>
        </aside>
        <div className="au-panel">
          {mode === "signup" ? <SignupPitch variant="compact" /> : null}
          <AuthForm
            mode={mode}
            destination={destination}
            intent={intent}
            googleProblem={googleProblem}
            firstNotice={state?.passwordChanged === true ? "Password changed. Log in with your new one." : ""}
            onModeChange={(next) => {
              const kept = new URLSearchParams(attributionSearch(location.search));
              if (allowedDestination(destination) && destination !== "/dashboard") kept.set("returnTo", destination);
              const search = kept.toString();
              navigate(
                { pathname: next === "signup" ? "/signup" : "/login", search: search ? `?${search}` : "" },
                { replace: true, state: { destination, intent } },
              );
            }}
          />
        </div>
      </div>
    </AuthLayout>
  );
}
