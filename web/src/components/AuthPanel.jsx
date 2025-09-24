import { useState } from "react";
import { gql } from "@apollo/client";
import { useMutation, useApolloClient } from "@apollo/client/react";

const SIGNUP = gql`
  mutation Signup($email: String!, $password: String!) {
    signup(email: $email, password: $password) {
      token
      user { id email }
    }
  }
`;

const LOGIN = gql`
  mutation Login($email: String!, $password: String!) {
    login(email: $email, password: $password) {
      token
      user { id email }
    }
  }
`;

export default function AuthPanel({ onClose }) {
  const [mode, setMode] = useState("login"); // 'login' | 'signup'
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const client = useApolloClient();

  const [doSignup, { loading: sLoading, error: sError }] = useMutation(SIGNUP, {
    onCompleted: async ({ signup }) => {
      localStorage.setItem("token", signup.token);
      await client.resetStore();
      onClose?.();
    },
  });

  const [doLogin, { loading: lLoading, error: lError }] = useMutation(LOGIN, {
    onCompleted: async ({ login }) => {
      localStorage.setItem("token", login.token);
      await client.resetStore();
      onClose?.();
    },
  });

  const submit = (e) => {
    e.preventDefault();
    if (!email || !password) return;
    if (mode === "signup") {
      doSignup({ variables: { email, password } });
    } else {
      doLogin({ variables: { email, password } });
    }
  };

  const loading = sLoading || lLoading;
  const error = sError || lError;

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,.45)",
      display: "grid", placeItems: "center", zIndex: 50
    }}>
      <div style={{
        width: 420, maxWidth: "92vw", background: "#fff", borderRadius: 12,
        padding: 16, boxShadow: "0 20px 60px rgba(0,0,0,.2)"
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ margin: 0 }}>{mode === "signup" ? "Create account" : "Sign in"}</h3>
          <button className="btn" onClick={onClose}>Close</button>
        </div>

        <form onSubmit={submit} style={{ display: "grid", gap: 12, marginTop: 12 }}>
          <label style={{ display: "grid", gap: 6 }}>
            <span>Email</span>
            <input
              type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              style={{ padding: 10, border: "1px solid #ddd", borderRadius: 8 }}
              required
            />
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            <span>Password</span>
            <input
              type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              style={{ padding: 10, border: "1px solid #ddd", borderRadius: 8 }}
              required
              minLength={6}
            />
          </label>

          {error && <div style={{ color: "crimson", fontSize: 14 }}>{error.message}</div>}

          <button className="btn btn-analytics" disabled={loading}>
            {loading ? "Please wait…" : (mode === "signup" ? "Sign up" : "Sign in")}
          </button>
        </form>

        <div style={{ marginTop: 10, fontSize: 14 }}>
          {mode === "signup" ? (
            <>Already have an account?{" "}
              <button className="btn btn-ghost" onClick={() => setMode("login")}>Sign in</button>
            </>
          ) : (
            <>New here?{" "}
              <button className="btn btn-ghost" onClick={() => setMode("signup")}>Create account</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
