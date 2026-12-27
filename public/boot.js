/* Runs while the app's files are still downloading. If this device was signed in last time, it asks
   "am I still signed in?" straight away, so the answer is usually waiting when the app starts
   (src/auth.tsx picks it up). It used to be asked only after the whole app had loaded.
   The sign-in pass lasts an hour, so on most visits it has run out: /api/auth/session renews it in the same answer.
   Answers: { user, passSeconds } = signed in; { signedOut: true } = the server said no; null = couldn't tell, the app asks itself.
   A stalled cellular or suspended socket is aborted after 20 seconds so a slow auth check is not
   cut off and retried while the first request is still in flight.
   The signed-in snapshot, when present, lives in localStorage beside stayblz.session and is written by the app, not here.
   A hard reload of /claim-game also starts status and today's picks immediately, so the board does not wait for the
   app shell before those reads begin. */
(function () {
  try {
    if (localStorage.getItem("stayblz.session") !== "1") return;
    if (location.pathname.indexOf("/claim-game") === 0) {
      var claimGet = function (path) {
        return fetch(path, { credentials: "include", cache: "no-store" })
          .then(function (response) {
            if (!response.ok) return null;
            return response.json();
          })
          .catch(function () {
            return null;
          });
      };
      var picksWindow = "today";
      try {
        picksWindow = new URLSearchParams(location.search).get("window") || "today";
      } catch (error) {
        picksWindow = "today";
      }
      var picksPath = "/api/claim-game/picks?limit=20&window=" + encodeURIComponent(picksWindow);
      window.__stayblzClaimStatus = claimGet("/api/claim-game/status");
      window.__stayblzClaimPicks = { path: picksPath, body: claimGet(picksPath) };
    }
    // One question: the server renews a pass that ran out by itself and answers { user: null } when signed out
    // (no 401 in the console on every visit). An API from before that change answers 404: the app asks itself.
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timer = setTimeout(function () {
      if (controller) controller.abort();
    }, 20000);
    var options = {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    };
    if (controller) options.signal = controller.signal;
    window.__stayblzSession = fetch("/api/auth/session", options)
      .then(function (response) {
        if (!response.ok) return null;
        return response.json().then(function (body) {
          if (body && body.user) return { user: body.user, passSeconds: body.passSeconds };
          return body && body.user === null ? { signedOut: true } : null;
        });
      })
      .catch(function () {
        return null;
      })
      .then(function (result) {
        clearTimeout(timer);
        return result;
      });
  } catch (error) {
    /* Storage blocked: the app asks in the usual way. */
  }
})();
