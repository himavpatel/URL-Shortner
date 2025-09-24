import { useMemo, useState } from "react";
import { gql } from "@apollo/client";
import { useMutation, useQuery, useApolloClient } from "@apollo/client/react";
// Hooks come from /react in v4
import { useDebounce } from "./hooks/useDebounce";
import AnalyticsPanel from "./components/AnalyticsPanel.jsx";

// ---- GraphQL ops ----
export const ALIAS_AVAILABLE = gql`
  query AliasAvailable($alias: String!) {
    aliasAvailable(alias: $alias)
  }
`;

export const CREATE_LINK = gql`
  mutation CreateLink($longUrl: String!, $customAlias: String) {
    createLink(longUrl: $longUrl, customAlias: $customAlias) {
      id
      code
      longUrl
      createdAt
      clickCount
      lastClickedAt
      ownerId
    }
  }
`;

export const LINKS = gql`
  query Links {
    links {
      id
      code
      longUrl
      createdAt
      clickCount
      lastClickedAt
      ownerId
    }
  }
`;

export const ME = gql`
  query Me {
    me { id email createdAt }
  }
`;

export default function App() {
  const [longUrl, setLongUrl] = useState("");
  const [alias, setAlias] = useState("");
  const [copiedCode, setCopiedCode] = useState(null);
  const [selectedCode, setSelectedCode] = useState(null);

  const [showAuth, setShowAuth] = useState(false);
  const [mineOnly, setMineOnly] = useState(false);
  const apollo = useApolloClient();
  const { data: meData } = useQuery(ME);
  const me = meData?.me || null;

  const logout = async () => {
    localStorage.removeItem("token");
    await apollo.resetStore();
  };

  const shortBase = useMemo(() => {
    const api = import.meta.env.VITE_API_URL || "http://localhost:4000/graphql";
    try {
      const u = new URL(api);
      return `${u.protocol}//${u.host}`;
    } catch {
      return "http://localhost:4000";
    }
  }, []);

  const debouncedAlias = useDebounce(alias, 400);

  const { data: aliasData, loading: aliasLoading, error: aliasError } = useQuery(
    ALIAS_AVAILABLE, { variables: { alias: debouncedAlias }, skip: !debouncedAlias }
  );

  const { data: linksData, loading: linksLoading, refetch: refetchLinks } =
    useQuery(LINKS, { fetchPolicy: "cache-and-network" });

  const [createLink, { data: createdData, loading: creating, error: createErr }] =
    useMutation(CREATE_LINK, { onCompleted: () => refetchLinks() });

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!longUrl.trim()) return;
    await createLink({
      variables: { longUrl: longUrl.trim(), customAlias: alias.trim() || null },
    });
    setLongUrl("");
  };

  const available = debouncedAlias && aliasData?.aliasAvailable;
  const aliasMsg = aliasError
    ? "Error checking alias"
    : aliasLoading && debouncedAlias
    ? "Checking..."
    : debouncedAlias
    ? available
      ? "Available ✓"
      : "Taken ✗"
    : "";

  const copy = async (text, code) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1200);
    } catch {}
  };

  return (
    <div style={{ maxWidth: 880, margin: "2rem auto", padding: "0 1rem", fontFamily: "system-ui, sans-serif" }}>
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        padding: "8px 0", marginBottom: 8
      }}>
        <div style={{ fontWeight: 700 }}>URL Shortener</div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {me ? (
            <>
              <span style={{ fontSize: 14, color: "#444" }}>Hi, {me.email}</span>
              <button className="btn" onClick={logout}>Log out</button>
            </>
          ) : (
            <button className="btn btn-analytics" onClick={() => setShowAuth(true)}>Sign in / Sign up</button>
          )}
        </div>
      </div>

      <h1 style={{ marginBottom: 8 }}>URL Shortener</h1>
      <p style={{ color: "#555", marginBottom: 20 }}>
        Create a short link and see alias availability (debounced).
      </p>

      <form onSubmit={onSubmit} style={{ display: "grid", gap: 12 }}>
        <label style={{ display: "grid", gap: 6 }}>
          <span>Long URL</span>
          <input
            type="url"
            value={longUrl}
            onChange={(e) => setLongUrl(e.target.value)}
            placeholder="https://example.com/very/long/url"
            required
            style={{ padding: 10, border: "1px solid #ddd", borderRadius: 8, outlineColor: "#888" }}
          />
        </label>

        <label style={{ display: "grid", gap: 6 }}>
          <span>Custom alias (optional)</span>
          <input
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            placeholder="my-alias"
            style={{ padding: 10, border: "1px solid #ddd", borderRadius: 8, outlineColor: "#888" }}
          />
        </label>

        {debouncedAlias ? (
          <div style={{ fontSize: 14, color: available ? "green" : aliasLoading ? "#555" : debouncedAlias ? "crimson" : "#555" }}>
            {aliasMsg}
          </div>
        ) : null}

        <button
          disabled={creating}
          style={{ padding: "10px 14px", background: "#111", color: "white", border: "none", borderRadius: 8, cursor: creating ? "not-allowed" : "pointer" }}
        >
          {creating ? "Creating..." : "Create Short Link"}
        </button>

        {createErr && <div style={{ color: "crimson", fontSize: 14 }}>Error: {createErr.message}</div>}
      </form>

      {createdData?.createLink && (
        <div style={{ marginTop: 24, padding: 12, border: "1px solid #eee", borderRadius: 10, background: "#fafafa" }}>
          <h3 style={{ marginTop: 0 }}>Created</h3>
          <p style={{ margin: "6px 0" }}>
            Short URL:{" "}
            <a href={`${shortBase}/${createdData.createLink.code}`} target="_blank" rel="noreferrer">
              {shortBase}/{createdData.createLink.code}
            </a>
          </p>
          <p style={{ margin: "6px 0", color: "#444" }}>Points to: {createdData.createLink.longUrl}</p>
        </div>
      )}

      <div style={{ marginTop: 28 }}>
        <h2 style={{ marginBottom: 10 }}>Recent Links</h2>
          {me && (
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14, marginBottom: 8 }}>
            <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
            Show only my links
          </label>
        )}
        {linksLoading && <div>Loading…</div>}
        {!linksLoading && (!linksData?.links || linksData.links.length === 0) && (
          <div style={{ color: "#666" }}>No links yet. Create your first one above.</div>
        )}
        <div style={{ display: "grid", gap: 10 }}>
          {(linksData?.links || [])
            .filter(l => !mineOnly || (me && l.ownerId === me.id))
            .map((l) => {
            const shortUrl = `${shortBase}/${l.code}`;
            return (
              <div key={l.id} style={{ border: "1px solid #eee", borderRadius: 10, padding: 12, display: "grid", gap: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <a href={shortUrl} target="_blank" rel="noreferrer" style={{ fontWeight: 600 }}>
                  {shortUrl}
                </a>

                {/* Copy button with success state */}
                <button
                  onClick={() => copy(shortUrl, l.code)}
                  className={`btn btn-icon ${copiedCode === l.code ? "btn-success" : "btn-ghost"}`}
                  aria-live="polite"
                >
                  {copiedCode === l.code ? "✓ Copied!" : "📋 Copy"}
                </button>

                {/* Analytics button */}
                <button
                  onClick={() => setSelectedCode(l.code)}
                  className="btn btn-icon btn-analytics"
                  title="View analytics"
                >
                  📊 Analytics
                </button>
              </div>
                <div style={{ fontSize: 14,wordBreak: "break-all" }}>→ {l.longUrl}</div>
                <div style={{ fontSize: 12,}}>
                  clicks: {l.clickCount} {l.lastClickedAt ? `• last: ${new Date(l.lastClickedAt).toLocaleString()}` : ""}
                </div>
                {selectedCode && (
                 <AnalyticsPanel
                   code={selectedCode}
                   onClose={() => setSelectedCode(null)}
                 />
               )}
              </div>
              
            );
          })}
        </div>
      </div>
      {showAuth && <AuthPanel onClose={() => setShowAuth(false)} />}

    </div>
  );
}
