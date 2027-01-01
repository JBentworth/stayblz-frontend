import { useState } from "react";
import { Link } from "react-router-dom";
import usePublicMotion from "../components/usePublicMotion";
import PublicHeader from "../components/PublicHeader";
import PublicFooter from "../components/PublicFooter";
import BackButton from "../components/ui/BackButton";
import { useAuth } from "../auth";
import { useFeatures } from "../features/flags";
import "./landing.css";
import "./faq.css";

const topics = [
  {
    id: "getting-started",
    name: "Getting started",
    questions: [
      {
        question: "What can I find on Stayblz?",
        answer:
          "Racing information (entries, results, workouts, stakes, leaders, and horse, jockey and trainer pages), a personal racing account for the horses and people you follow, Stallions, the Marketplace, Stayblz Chat, Stayblz Paddock video calls, and an optional stable workspace for owners and teams.",
      },
      {
        question: "Do I need an account to browse?",
        answer:
          "Stallion pages, Updates, this help page, the status page, and a public community post shared from the feed open without an account. A guest can also join a Paddock call from its link. Everything else needs a free account. Having an account does not grant access to anyone’s private stable.",
      },
      {
        question: "A link asked me to log in. Will I get back to it?",
        answer:
          "Yes. When a link needs an account, Stayblz takes you to the log in page and opens that page for you right after you log in.",
      },
    ],
  },
  {
    id: "your-account",
    name: "Your account",
    questions: [
      {
        question: "How do I create an account?",
        answer:
          "Choose Sign up, enter your name and email address, set a password and agree to the Terms of Service. We email you a link: open it to verify your account. Then add your country and your part in racing on “Finish your profile” (you can skip it and do it later from your profile). Your part in racing is profile information. It does not change what you can access.",
      },
      {
        question: "Where are the Terms of Service?",
        answer:
          "The Terms of Service and Privacy Notice are on the Terms of Service page and the combined Terms & Privacy page. They apply to the public website and to the signed-in app. Using Stayblz means you agree to them. They prohibit copying Stayblz and using bots or other automated tools to access the service.",
      },
      {
        question: "Why hasn’t my confirmation email arrived?",
        answer:
          "Check your spam or junk folder and the address you entered. You can ask for another email from the log in form, up to three times in 15 minutes for one address; after that, wait a little before trying again.",
      },
      {
        question: "What if my email link has expired?",
        answer:
          "Return to the login page and request a new confirmation or password reset email. Use the most recent link. Each link can be used only once.",
      },
      {
        question: "How do I reset my password?",
        answer:
          "Choose Forgot password on the login form and enter your account email. Follow the emailed link to set a new password, then log in again. Use 12–128 characters with uppercase and lowercase letters and a number.",
      },
      {
        question: "Where can I update my profile?",
        answer:
          "After logging in, open your account to update your name, country, and connection to racing. Profile changes do not change your permissions.",
      },
      {
        question: "How do I delete my Stayblz account?",
        answer:
          "Stayblz LLC deletes a Stayblz account when you ask. There is no delete-account button in the signed-in app yet. Email jason@stayblz.com from the email address registered on the account, or follow the public steps at https://stayblz-app.com/delete-account. We confirm the request, then delete the account and associated personal data within 30 days. Some billing and tax records may be kept when the law or accounting rules require it.",
      },
      {
        question: "How do I contact Stayblz support?",
        answer:
          "Email Stayblz LLC at jason@stayblz.com. You can also open Support & contact at https://stayblz-app.com/support. Write from the email address on your Stayblz account when you can.",
      },
    ],
  },
  {
    id: "racing-records",
    name: "Racing records",
    questions: [
      {
        question: "Why is a section empty?",
        answer:
          "A section stays empty until records have been published. Stayblz does not fill empty sections with sample races, horses, or results.",
      },
      {
        question: "Do I need to refresh the overview?",
        answer:
          "The overview checks for updates automatically while this tab is active. It also tries again when your connection returns. You can still use Refresh for an immediate check.",
      },
      {
        question: "What happens if records can’t be loaded?",
        answer:
          "Stayblz retries automatically. If records were already loaded, they stay on screen while an update is attempted. An error message means the latest update could not be checked.",
      },
    ],
  },
  {
    id: "using-stayblz",
    name: "Using Stayblz",
    questions: [
      {
        question: "Can I use Stayblz on my phone?",
        answer:
          "Yes. The pages adjust to smaller screens, and you can install Stayblz like an app (see below). Wide racing tables scroll sideways within their panels so the rest of the page stays in place.",
      },
      {
        question: "How do I install Stayblz as an app?",
        answer:
          "Tap “Get the app” (on the log in page, in the menu on phones, or the phone icon at the top on computers) and follow the steps for your device. On iPhone and iPad: tap Share, then Add to Home Screen, then Add. On Android: open the browser menu and tap Install app. On a computer in Chrome or Edge: click the install icon at the right of the address bar. Stayblz then opens in one tap, in its own window.",
      },
      {
        question: "Why don’t I get notifications on my iPhone?",
        answer:
          "On iPhone and iPad, websites can only send notifications from the Stayblz app on your Home Screen (iOS 16.4 or newer). Add Stayblz to your Home Screen, open it from there, log in and tap Turn on when it asks. If you still see nothing, check Settings → Notifications → Stayblz, and turn off Focus. On any device you can send yourself a test from My account → Notifications.",
      },
      {
        question: "How do I change the theme?",
        answer:
          "Use the sun and moon switch at the top of any page to change between the light and dark looks. Your choice is saved in this browser.",
      },
      {
        question: "Why can’t I open a private stable?",
        answer:
          "Email verification confirms ownership of your email address. Private stable access requires separate permission; signing up does not grant access to another stable’s information.",
      },
      {
        question: "Do I need to be a superadmin to manage a stable?",
        answer:
          "No. In My stables & team, create your own stable or accept an invitation addressed to your account email. Stable owners and managers maintain horse records and invite teammates. Members can view horses, post stable updates, and use conversations they participate in. Superadmin is a separate platform administration role.",
      },
      {
        question: "How do I leave or delete my stable?",
        answer:
          "Managers and members open My stables & team and choose Leave stable; what they added stays with the stable. The owner chooses Leave or delete there instead. As the owner, you can hand the stable over to a teammate and leave, or delete it permanently with its inventory, tracker, Virtual Stayblz list, team chats and Barn office. A stable can’t be deleted while a payment is still going through or its Barn office balance isn’t settled. Clients keep the bills and receipts they were already sent.",
      },
      {
        question: "How do Stayblz Paddock video calls work?",
        answer:
          "Open Stayblz Paddock, start a call and share its link or code, or ring people from a chat. Calls run in the browser with nothing to install, and guests without an account can ask to join from the link. A room holds up to 12 people; the picture gets lighter as the room fills so everyone keeps up. Allow the camera and microphone when your browser asks.",
      },
      {
        question: "A page is slow. Is it my internet or Stayblz?",
        answer:
          "Open “Status & speed” at the bottom of any page. It measures your connection and Stayblz’s servers side by side and tells you which one is slow right now, with what to do about it.",
      },
      {
        question: "Who can read my messages?",
        answer:
          "Personal messages are private to their conversation participants and do not require stable membership. Team conversations also require current membership of that stable. Stayblz staff accounts cannot open conversations they are not part of. New messages show up by themselves within a moment, and you can get a notification for them on your device.",
      },
      {
        question: "Do I have to own a stable to use My racing?",
        answer:
          "No. Your account holds follows for horses, jockeys and trainers, a private race notebook, alert preferences and personal messages. The virtual stable is a list of racing favorites. Inventory, training records and team updates are in the separate optional stable workspace. Racing alerts for what you follow arrive in the bell and as notifications on your device; alerts by email are not available.",
      },
    ],
  },
];

const DELETE_FAQ_IN_APP =
  "Stayblz LLC deletes a Stayblz account when the signed-in owner asks. Sign in, open Account, then Delete account, type DELETE, and confirm with your password or a sign-in from the last 15 minutes. The public steps are at https://stayblz-app.com/delete-account. If you cannot sign in, email jason@stayblz.com from the email address registered on the account. Billing and tax records may be kept when the law or accounting rules require it.";

export default function FAQ() {
  const pageRef = usePublicMotion();
  const signedIn = !!useAuth().user;
  const flags = useFeatures();
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const source = flags.accountDeletion
    ? topics.map((topic) => ({
        ...topic,
        questions: topic.questions.map((item) =>
          item.question === "How do I delete my Stayblz account?" ? { ...item, answer: DELETE_FAQ_IN_APP } : item,
        ),
      }))
    : topics;
  const filtered = source
    .map((topic) => ({
      ...topic,
      questions: topic.questions.filter((item) =>
        `${item.question} ${item.answer}`.toLowerCase().includes(query),
      ),
    }))
    .filter((topic) => topic.questions.length);
  const count = filtered.reduce(
    (total, topic) => total + topic.questions.length,
    0,
  );
  return (
    <div className="landing gx-layer gx-public" id="top" ref={pageRef}>
      <a className="ld-skip" href="#faq-main">
        Skip to questions
      </a>
      <PublicHeader />
      <main className="faq-main" id="faq-main">
        <BackButton className="legal-back public-back" signedIn={signedIn} />
        <div className="faq-intro">
          <div>
            <span className="ld-kicker">THE HELP DESK / STAYBLZ</span>
            <h1>
              Frequently asked <em>questions.</em>
            </h1>
            <p>Short answers about accounts, racing records, calls, chat and finding your way around.</p>
          </div>
          <span className="faq-monogram" aria-hidden="true">
            ?
          </span>
        </div>
        <div className="faq-layout">
          <aside className="faq-index" aria-label="Question topics">
            <span className="ld-kicker">IN THIS GUIDE</span>
            {topics.map((topic, i) => (
              <a
                href={`#${topic.id}`}
                key={topic.id}
                onClick={() => setSearch("")}
              >
                <span>0{i + 1}</span>
                {topic.name}
                <span aria-hidden="true">↗</span>
              </a>
            ))}
            <div className="faq-account">
              <h2>Ready to get started?</h2>
              <p>Log in, or create a free account in a minute.</p>
              <Link to="/login">
                Go to Stayblz <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </aside>
          <div className="faq-answers">
            <label className="faq-search">
              Find a question
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Try ‘password’ or ‘results’"
              />
            </label>
            <p className="faq-count" role="status" aria-live="polite">
              {query
                ? `${count} ${count === 1 ? "answer" : "answers"} found`
                : "Frequently asked questions"}
            </p>
            {filtered.length ? (
              filtered.map((topic) => (
                <section
                  id={topic.id}
                  key={topic.id}
                  className="faq-topic ld-reveal"
                  aria-labelledby={`${topic.id}-heading`}
                >
                  <h2 id={`${topic.id}-heading`}>{topic.name}</h2>
                  {topic.questions.map((item) => (
                    <details
                      key={`${query}:${item.question}`}
                      open={query ? true : undefined}
                    >
                      <summary>
                        {item.question}
                        <span aria-hidden="true">+</span>
                      </summary>
                      <div className="faq-answer">
                        <p>{item.answer}</p>
                      </div>
                    </details>
                  ))}
                </section>
              ))
            ) : (
              <div className="faq-empty">
                <h2>No matching questions</h2>
                <p>Try a shorter search or choose a topic.</p>
                <button
                  className="ld-button ld-button-gold"
                  onClick={() => setSearch("")}
                >
                  Clear search
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
