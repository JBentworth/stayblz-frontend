import { Link, useLocation } from "react-router-dom";
import AuthLayout from "../components/auth/AuthLayout";
import { SIGNUP_VALUE_POINTS } from "../content/signupValue";
import { attributionSearch } from "../share/links";
import "./landing-home.css";

/** Signed-out home: US racing pitch, shipped value points, and one primary signup CTA. */
export default function Landing() {
  const { search } = useLocation();
  const kept = attributionSearch(search);
  const signupTo = { pathname: "/signup", search: kept };
  const loginTo = { pathname: "/login", search: kept };

  return (
    <AuthLayout className="lh-page">
      <div className="lh-wrap">
        <section className="lh-hero gx-glass" aria-labelledby="lh-title">
          <p className="lh-kicker">US Thoroughbred &amp; Quarter Horse racing</p>
          <h1 id="lh-title">Horse racing, horses, and stables in one place</h1>
          <p className="lh-lede">
            Entries and results, live Stayblz TV, horse profiles, and barn tools for owners, trainers, breeders, and racing fans.
          </p>
          <div className="lh-actions">
            <Link className="lh-cta" to={signupTo}>
              Create a free account
            </Link>
            <Link className="lh-login" to={loginTo}>
              Log in
            </Link>
          </div>
          <p className="lh-free">Free to join. No card needed.</p>
        </section>

        <section className="lh-values" aria-labelledby="lh-values-title">
          <h2 id="lh-values-title">What you can do on Stayblz</h2>
          <ul className="lh-grid">
            {SIGNUP_VALUE_POINTS.map((item) => (
              <li key={item.title} className="lh-card gx-glass">
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="lh-who gx-glass" aria-labelledby="lh-who-title">
          <h2 id="lh-who-title">Built for the people around the horse</h2>
          <ul>
            <li>
              <strong>Owners</strong>
              <span>Keep horse profiles, follow the races, and share a horse with a co-owner.</span>
            </li>
            <li>
              <strong>Trainers</strong>
              <span>Use barn inventory, Team Chat, care notes, and horse alerts in one workspace.</span>
            </li>
            <li>
              <strong>Breeders</strong>
              <span>Browse stallions, Stallion Match, auctions, and published stakes races.</span>
            </li>
            <li>
              <strong>Racing fans</strong>
              <span>Read entries and results, watch Stayblz TV, and play Claim Game.</span>
            </li>
          </ul>
        </section>
      </div>
    </AuthLayout>
  );
}
