import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import AuthLayout from "../components/auth/AuthLayout";
import AuthForm from "../components/auth/AuthForm";
import { allowedDestination } from "../authDestination";
import { googleProblemText } from "../components/auth/providers";
import { attributionSearch } from "../share/links";

/**
 * The signed-out front door: log in (/, /login) or sign up (/signup), nothing else (boss + senior dev, 2026-11-19).
 * Signed-in visitors never see it (App.tsx sends them to /dashboard).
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

  return (
    <AuthLayout>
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
    </AuthLayout>
  );
}
