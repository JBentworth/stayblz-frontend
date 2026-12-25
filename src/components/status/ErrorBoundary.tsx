import { Component, type ErrorInfo, type ReactNode } from "react";
import StatusPage, { type StatusKind } from "./StatusPage";
import { isStaleBuildError, reloadAppForUpdate, reloadForUpdate } from "../../staleBuild";

interface Props {
  children: ReactNode;
  /** Full page (top level) or inside the signed-in layout (keeps the navigation). */
  standalone?: boolean;
}

/**
 * Catches crashes so people see a friendly page instead of a blank screen or code. A page file that no longer exists
 * after a release reloads once by itself ("outdated"); offline, it says so instead of "something went wrong".
 */
interface State {
  failed: StatusKind | null;
  /** A page's file couldn't be downloaded (offline, or replaced by a release): only a reload can fetch it again. */
  file: boolean;
  tries: number;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: null, file: false, tries: 0 };

  static getDerivedStateFromError(error: unknown) {
    const stale = isStaleBuildError(error);
    return { failed: (stale && navigator.onLine === false ? "offline" : stale ? "outdated" : "error") as StatusKind, file: stale };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (this.state.failed === "outdated" && reloadForUpdate()) return;
    // Only the developer console sees details.
    console.error("Stayblz page error", error, info.componentStack);
  }

  /**
   * "Try again" draws the page again in place the first time; if it fails again, the next try reloads the app.
   * A page file that didn't download reloads straight away (the saved copy of Stayblz makes that quick).
   */
  retry = () => {
    if (this.state.file || this.state.tries >= 1) void reloadAppForUpdate();
    else this.setState({ failed: null, tries: this.state.tries + 1 });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return <StatusPage kind={this.state.failed} standalone={this.props.standalone} onRetry={this.retry} />;
  }
}
