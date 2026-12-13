import { Component, useState } from "react";
import { Link } from "react-router-dom";

class GameErrorBoundaryInner extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) {
      console.error("Game screen failed to render:", error, info.componentStack);
    }
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <main
        role="alert"
        style={{
          maxWidth: 560,
          margin: "4rem auto",
          padding: "2rem",
          textAlign: "center",
          background: "#fff",
          border: "1px solid #e5e7eb",
          borderRadius: 12,
          color: "#20243a",
        }}
      >
        <h2 style={{ marginBottom: 12 }}>This game ran into a problem</h2>
        <p style={{ marginBottom: 20, color: "#62677a" }}>
          {this.props.gameTitle} could not be displayed. You can try loading it again or return to the game catalog.
        </p>
        <div style={{ display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
          <button type="button" onClick={this.props.onRetry}>Try again</button>
          <Link to="/">Back to games</Link>
        </div>
      </main>
    );
  }
}

export default function GameErrorBoundary({ gameTitle, children }) {
  const [retryKey, setRetryKey] = useState(0);

  return (
    <GameErrorBoundaryInner
      key={retryKey}
      gameTitle={gameTitle}
      onRetry={() => setRetryKey(value => value + 1)}
    >
      {children}
    </GameErrorBoundaryInner>
  );
}
