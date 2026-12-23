import { useState } from "react";
import { supabase } from "./supabase";

export function Login() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMsg("메일이나 비밀번호가 맞지 않아요. 처음이면 아래에서 계정을 만들어 주세요.");
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
      if (error) setMsg(error.message.includes("closed") || error.message.includes("Database") ? "이 주소로는 계정을 만들 수 없어요." : "계정을 만들지 못했어요. 비밀번호는 8자 이상으로 해 주세요.");
      else if (!data.session) setMsg("확인 메일을 보냈어요. 메일의 링크를 누른 뒤 여기서 로그인해 주세요.");
    }
    setBusy(false);
  }

  return (
    <div className="login">
      <form className="login-card glass" onSubmit={submit}>
        <div className="brand-dot" aria-hidden="true">한</div>
        <h1>한 걸음</h1>
        <p className="sub">오늘도 한 걸음, 어디까지 왔는지 한눈에.</p>
        <label>
          <span>메일</span>
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          <span>비밀번호</span>
          <input type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {msg && <p className="note" role="status">{msg}</p>}
        <button className="btn primary" disabled={busy}>{mode === "in" ? "로그인" : "계정 만들기"}</button>
        <button type="button" className="btn ghost" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(null); }}>
          {mode === "in" ? "처음이에요, 계정 만들기" : "계정이 있어요, 로그인"}
        </button>
      </form>
    </div>
  );
}
