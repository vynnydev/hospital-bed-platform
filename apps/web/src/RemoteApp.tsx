import { Component, type ReactNode } from "react";
import { PageHeader } from "web-shared/PageHeader";

interface Props {
  title: string;
  children: ReactNode;
}

/**
 * An app that does not open must not take the shell with it.
 * There is no Suspense here: with nothing to show while the app loads, it would only delay the first
 * drawing, because React keeps a fallback on the screen for 300 ms.
 */
export class RemoteApp extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <>
        <PageHeader title={this.props.title} />
        <main className="page-width -mt-14 pb-8">
          <div className="rounded-card bg-surface p-6 shadow-lg">
            <p role="alert">Esta parte do sistema não abriu.</p>
            <button
              type="button"
              // The browser remembers a file that failed, so only a new page asks for it again.
              onClick={() => globalThis.location.reload()}
              className="focus-ring mt-4 min-h-10 cursor-pointer rounded-full bg-content px-5 text-page"
            >
              Tentar de novo
            </button>
          </div>
        </main>
      </>
    );
  }
}
