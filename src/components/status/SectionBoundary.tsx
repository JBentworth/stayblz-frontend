import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  label: string;
  children: ReactNode;
}

interface State {
  failed: boolean;
}

/** One horse-page section can fail without replacing the whole profile. */
export default class SectionBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`Stayblz section error (${this.props.label})`, error, info.componentStack);
  }

  render() {
    if (this.state.failed) {
      return <p className="care-note" role="alert">{this.props.label} couldn't be shown. The rest of this horse is still here.</p>;
    }
    return this.props.children;
  }
}
