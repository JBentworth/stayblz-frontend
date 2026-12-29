import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { api } from "../api";
import { isInvalidPersonName, personNameApiMessage, validateRealPersonName } from "../realPersonName";
import AuthLayout from "../components/auth/AuthLayout";
import CommunityRoleFields from "../components/account/CommunityRoleFields";
import { countries } from "../components/landing/countries";
import InstallGuide, { AppGlyph } from "../install/InstallGuide";
import { useInstall } from "../install/installState";
import { NotificationsProvider, useNotifications } from "../notifications/NotificationsContext";
import NotificationSetup from "../notifications/NotificationSetup";
import PersonaChoice from "../onboarding/PersonaChoice";
import { isRacingFanRole, personaSchemaPending, racingFanStoreReady, savePersona, type OnboardingPersona } from "../onboarding/racingFan";
import { paperTicketCoachOpen } from "../paper-tickets/access";
import { useFeatures } from "../features/flags";
import type { User } from "../types";
import "../install/install.css";
import "../onboarding/racing-fan.css";

/** Sign-up asks only for a name; country and racing role come here, after the email is verified. */
export const profileComplete = (user: User) => !!user.profile?.country && !!user.profile?.racingRole;

/**
 * "Finish your profile" (/welcome), opened from the "You're verified" page or right after an immediate signup:
 * 1) racing details, 2) get Stayblz on this device (install the app, turn on notifications). Both can be skipped;
 * the profile page edits it all later.
 */
export default function Welcome() {
  return (
    <NotificationsProvider>
      <WelcomeSteps />
    </NotificationsProvider>
  );
}

function WelcomeSteps() {
  const { user, acceptUser } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(user && profileComplete(user) ? 2 : 1);
  const profile = user?.profile;
  const [firstName, setFirstName] = useState(profile?.firstName ?? "");
  const [lastName, setLastName] = useState(profile?.lastName ?? "");
  const [country, setCountry] = useState(profile?.country ?? "");
  const [city, setCity] = useState(profile?.city ?? "");
  const [racingRole, setRacingRole] = useState(profile?.racingRole ?? "");
  const [communityRoles, setCommunityRoles] = useState<string[]>(profile?.communityRoles ?? []);
  const [organisation, setOrganisation] = useState(profile?.organisation ?? "");
  const [personaId, setPersonaId] = useState(isRacingFanRole(profile?.racingRole) ? "racing_fan" : "");
  const [fanReady, setFanReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");
  const first = firstName.trim() || profile?.firstName?.trim();
  const racingFan = fanReady && (personaId === "racing_fan" || isRacingFanRole(racingRole));

  useEffect(() => {
    const controller = new AbortController();
    void racingFanStoreReady(controller.signal).then((ready) => {
      if (!controller.signal.aborted) setFanReady(ready);
    });
    return () => controller.abort();
  }, []);

  function choosePersona(persona: OnboardingPersona) {
    setPersonaId(persona.id);
    if (persona.id === "racing_fan") {
      setRacingRole("racing_fan");
      setOrganisation("");
    } else if (persona.racingRole) {
      setRacingRole(persona.racingRole);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !user) return;
    const nameProblem = validateRealPersonName(firstName, lastName);
    if (nameProblem) {
      setNameError(nameProblem);
      setError("");
      return;
    }
    if (fanReady && !personaId) {
      setError("Choose how you take part in racing.");
      return;
    }
    setBusy(true);
    setError("");
    setNameError("");
    try {
      if (fanReady && personaId) {
        try {
          await savePersona(personaId);
        } catch (reason) {
          if (personaSchemaPending(reason) && personaId === "racing_fan") {
            setError("Racing Fan isn't available yet. Choose another role to continue.");
            setBusy(false);
            return;
          }
          if (!personaSchemaPending(reason)) throw reason;
        }
      }
      const result = await api.patch<{ user: User }>("/api/auth/profile", {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        country,
        city: city.trim(),
        racingRole: racingFan ? "racing_fan" : racingRole,
        communityRoles,
        organisation: racingFan ? "" : organisation.trim(),
        bio: profile?.bio ?? "",
      });
      acceptUser(result.user);
      setStep(2);
    } catch (reason) {
      const message = personNameApiMessage(reason, "Your details couldn't be saved. Try again.");
      if (isInvalidPersonName(reason)) {
        setNameError(message);
        setError("");
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <section className="au-solo is-wide gx-glass" aria-labelledby="welcome-title">
        <span className="au-step">Step {step} of 2</span>
        {step === 1 ? (
          <>
            <h1 id="welcome-title">Finish your profile{first ? `, ${first}` : ""}</h1>
            <p className="au-lede">Tell people where you are and your part in racing. It shows on your profile and in Stayblz Chat.</p>
            <form className="au-form" onSubmit={save} aria-label="Your racing details">
              {error && (
                <p className="au-msg is-error" role="alert">
                  {error}
                </p>
              )}
              <div className="au-pair">
                <label className="au-field">
                  <span>First name</span>
                  <input
                    name="firstName"
                    autoComplete="given-name"
                    value={firstName}
                    onChange={(e) => {
                      setFirstName(e.target.value);
                      if (nameError) setNameError("");
                    }}
                    maxLength={60}
                    required
                    aria-invalid={!!nameError || undefined}
                    aria-describedby={nameError ? "welcome-name-error" : undefined}
                  />
                </label>
                <label className="au-field">
                  <span>Last name</span>
                  <input
                    name="lastName"
                    autoComplete="family-name"
                    value={lastName}
                    onChange={(e) => {
                      setLastName(e.target.value);
                      if (nameError) setNameError("");
                    }}
                    maxLength={60}
                    required
                    aria-invalid={!!nameError || undefined}
                    aria-describedby={nameError ? "welcome-name-error" : undefined}
                  />
                </label>
              </div>
              {nameError && (
                <p className="au-name-error" id="welcome-name-error" role="alert">
                  {nameError}
                </p>
              )}
              <div className="au-pair">
                <label className="au-field">
                  <span>Country</span>
                  <select name="country" autoComplete="country" value={country} onChange={(e) => setCountry(e.target.value)} required>
                    <option value="">Select country</option>
                    {countries.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="au-field">
                  <span>
                    Town or city <span className="au-optional">(optional)</span>
                  </span>
                  <input name="city" autoComplete="address-level2" value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} />
                </label>
              </div>
              {fanReady ? <PersonaChoice value={personaId} onChange={choosePersona} disabled={busy} /> : null}
              {racingFan ? (
                <p className="au-lede">Racing Fan needs no barn and no horse setup. Next you can watch races and open Racing Challenge.</p>
              ) : !fanReady || personaId ? (
                <CommunityRoleFields variant="app" primary={racingRole} extras={communityRoles} onPrimary={setRacingRole} onExtras={setCommunityRoles} disabled={busy} showRacingFan={fanReady} />
              ) : null}
              {!racingFan && (
                <label className="au-field">
                  <span>
                    Stable, farm or organisation <span className="au-optional">(optional)</span>
                  </span>
                  <input name="organisation" autoComplete="organization" value={organisation} onChange={(e) => setOrganisation(e.target.value)} maxLength={100} />
                </label>
              )}
              <button className="au-submit" type="submit" disabled={busy}>
                {busy ? "Saving…" : "Save and continue"}
              </button>
              <button type="button" className="au-back" onClick={() => setStep(2)}>
                Skip for now
              </button>
            </form>
          </>
        ) : (
          <DeviceStep onDone={() => navigate("/dashboard", { replace: true })} />
        )}
      </section>
    </AuthLayout>
  );
}

/** Step 2: the app and notifications on this device. Each card says when it's done. */
function DeviceStep({ onDone }: { onDone: () => void }) {
  const { user } = useAuth();
  const flags = useFeatures();
  const coachOpen = paperTicketCoachOpen(flags);
  const racingFan = isRacingFanRole(user?.profile?.racingRole);
  const { installed, platform } = useInstall();
  const n = useNotifications();
  const [installOpen, setInstallOpen] = useState(false);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const notifyDone = !!n.settings?.enabled && (n.deviceReady || n.pushState === "unsupported");
  const ios = platform.startsWith("ios");
  return (
    <>
      <h1 id="welcome-title">Get Stayblz on this device</h1>
      <p className="au-lede">
        {ios
          ? "On iPhone, add Stayblz to your Home Screen first — that's where notifications work."
          : "Open Stayblz in one tap and hear about messages, mentions and calls straight away."}
      </p>
      <div className="wl-cards">
        <button type="button" className={`wl-card${installed ? " is-done" : ""}`} onClick={() => setInstallOpen(true)}>
          <span className="wl-card-icon" aria-hidden="true">
            {installed ? "✓" : <AppGlyph size={22} />}
          </span>
          <span>
            <strong>{installed ? "The app is installed" : "Install the Stayblz app"}</strong>
            <small>{installed ? "Stayblz opens like any other app here." : ios ? "Share → Add to Home Screen. We'll show you." : "One click, no app store."}</small>
          </span>
        </button>
        <button type="button" className={`wl-card${notifyDone ? " is-done" : ""}`} onClick={() => setNotifyOpen(true)}>
          <span className="wl-card-icon" aria-hidden="true">
            {notifyDone ? "✓" : "🔔"}
          </span>
          <span>
            <strong>{notifyDone ? "Notifications are on" : "Turn on notifications"}</strong>
            <small>{notifyDone ? "Send a test any time from Notification settings." : "Messages, mentions, reactions, requests and calls."}</small>
          </span>
        </button>
      </div>
      {racingFan && (
        <div className="rf-next" data-testid="racing-fan-next">
          <Link className="rf-primary" to="/stayblz-data">Watch races</Link>
          <Link className="rf-glass" to="/challenge">Racing Challenge</Link>
          {coachOpen ? <Link className="rf-glass" to="/paper-tickets">Ticket coach</Link> : null}
        </div>
      )}
      <div className="au-actions">
        <button type="button" className="au-submit" onClick={onDone}>
          Go to Stayblz
        </button>
        <Link className="au-back" to="/account">
          Edit your full profile
        </Link>
      </div>
      {installOpen && <InstallGuide onClose={() => setInstallOpen(false)} />}
      {notifyOpen && <NotificationSetup onClose={() => setNotifyOpen(false)} />}
    </>
  );
}
