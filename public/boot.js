/* Runs while the app's files are still downloading. If this device was signed in last time, it asks
   "am I still signed in?" straight away, so the answer is usually waiting when the app starts
   (src/auth.tsx picks it up). It used to be asked only after the whole app had loaded.
   The sign-in pass lasts an hour, so on most visits it has run out: then this renews it here too
   (the renewal answers with the same account details), instead of leaving that for the app to do later.
   Answers: { user } = signed in; { signedOut: true } = the server said no; null = couldn't tell, the app asks itself.
   Nothing private is kept: the note in localStorage only says "signed in" or "signed out". */
(function () {
  try {
    if (localStorage.getItem("stayblz.session") !== "1") return;
    var ask = function (path, method) {
      return fetch(path, {
        method: method,
        credentials: "include",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
      });
    };
    var read = function (response) {
      return response.json().then(function (body) {
        return body && body.user ? { user: body.user } : null;
      });
    };
    window.__stayblzSession = ask("/api/auth/me", "GET")
      .then(function (response) {
        if (response.ok) return read(response);
        if (response.status !== 401) return null;
        return ask("/api/auth/refresh", "POST").then(function (renewed) {
          if (renewed.ok) return read(renewed);
          return renewed.status === 401 ? { signedOut: true } : null;
        });
      })
      .catch(function () {
        return null;
      });
  } catch (error) {
    /* Storage blocked: the app asks in the usual way. */
  }
})();
