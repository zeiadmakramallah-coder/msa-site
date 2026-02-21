"use client";

import { useEffect, useState } from "react";

export default function LoginPage() {
  const [callbackUrl, setCallbackUrl] = useState("/admin/gallery");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const callback = params.get("callbackUrl");
    if (callback) setCallbackUrl(callback);
  }, []);

  async function onSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");

    const response = await fetch("/api/admin/session/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await response.json().catch(() => ({}));
    setLoading(false);

    if (!response.ok) {
      setError(data.error || "Login failed");
      return;
    }
    window.location.href = callbackUrl;
  }

  return (
    <main className="login-shell">
      <div className="login-panel">
        <h1>Admin Sign In</h1>
        <p>Enter your approved admin email and admin password to access gallery management.</p>
        <form onSubmit={onSubmit}>
          <label>
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="admin@example.com"
            />
          </label>
          <label>
            Admin password
            <input
              type="password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Configured via ADMIN_LOGIN_PASSWORD"
            />
          </label>
          <button type="submit" disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
        {error ? <p className="gallery-error">{error}</p> : null}
      </div>
    </main>
  );
}
