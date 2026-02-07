"use client";

import { useMemo, useRef, useState } from "react";

function Field({ label, hint, error, children }) {
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div style={{ fontWeight: 650 }}>{label}</div>
        {hint ? <div className="small muted">{hint}</div> : null}
      </div>
      {children}
      {error ? <div data-testid="error-text" style={{ color: "#ff9aa9" }}>{error}</div> : null}
    </div>
  );
}

function Input(props) {
  return (
    <input
      {...props}
      style={{
        width: "100%",
        padding: "10px 12px",
        borderRadius: 12,
        border: "1px solid rgba(255,255,255,0.16)",
        background: "rgba(255,255,255,0.06)",
        color: "#e8ecff",
        outline: "none",
      }}
    />
  );
}

function Select(props) {
  return (
    <select
      {...props}
      style={{
        width: "100%",
        padding: "10px 12px",
        borderRadius: 12,
        border: "1px solid rgba(255,255,255,0.16)",
        background: "rgba(255,255,255,0.06)",
        color: "#e8ecff",
        outline: "none",
      }}
    />
  );
}

export default function MockSignup() {
  const [step, setStep] = useState(1);

  // intentional friction: password rule hidden until submit
  const [email, setEmail] = useState("test@example.com");
  const [password, setPassword] = useState("pass"); // invalid by rule; forces error
  const [phone, setPhone] = useState("03001234567"); // missing country code to force friction
  const [otp, setOtp] = useState("");
  const [first, setFirst] = useState("Sam");
  const [last, setLast] = useState("Khan");
  const [country, setCountry] = useState("PK");

  // friction: confusing label
  const [idNumber, setIdNumber] = useState("");

  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const sentOtpRef = useRef(false);

  const header = useMemo(() => {
    if (step === 1) return "Create account";
    if (step === 2) return "Verify your number";
    if (step === 3) return "Complete profile";
    return "Welcome";
  }, [step]);

  function clearErrors() {
    setErrors({});
  }

  async function onContinueStep1() {
    clearErrors();
    const next = {};
    if (!email.includes("@")) next.email = "Please enter a valid email address.";
    // Password rule: at least 8 chars, one number. But rule is NOT shown until error.
    if (password.length < 8 || !/\d/.test(password)) {
      next.password = "Password is invalid.";
    }
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    setStep(2);
  }

  async function onSendOtp() {
    clearErrors();
    const next = {};
    // friction: requires +country code
    if (!phone.startsWith("+")) {
      next.phone = "Phone must include country code (e.g. +92...).";
    }
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    // intentional delay/spinner
    setBusy(true);
    await new Promise((r) => setTimeout(r, 3200));
    sentOtpRef.current = true;
    setBusy(false);
  }

  async function onContinueStep2() {
    clearErrors();
    const next = {};
    if (!sentOtpRef.current) next.otp = "Please send OTP first.";
    if (otp.trim().length !== 6) next.otp = "OTP must be 6 digits.";
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    setStep(3);
  }

  async function onFinish() {
    clearErrors();
    const next = {};
    if (!first.trim()) next.first = "First name is required.";
    if (!last.trim()) next.last = "Last name is required.";
    // friction: confusing ID number required but not explained
    if (!idNumber.trim()) next.idNumber = "ID number is required.";
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    setBusy(true);
    await new Promise((r) => setTimeout(r, 800));
    setBusy(false);
    setStep(4);
  }

  return (
    <div className="grid" style={{ gap: 16 }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <div className="h1" data-testid="page-title">{header}</div>
          <div className="muted small">
            Mock signup flow with intentional friction for demo.
          </div>
        </div>
        <div className="row">
          <a className="btn2" href="/">Dashboard</a>
          <span className="badge">Step {Math.min(step,3)} / 3</span>
        </div>
      </div>

      <div className="card">
        {step === 1 ? (
          <div className="grid">
            <Field label="Email" error={errors.email}>
              <Input data-testid="email" value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="you@company.com" />
            </Field>

            <Field label="Password" hint="(rules shown after submit)" error={errors.password}>
              <Input data-testid="password" value={password} onChange={(e)=>setPassword(e.target.value)} placeholder="••••••••" type="password" />
              {errors.password ? (
                <div className="small muted" data-testid="password-rules">
                  Password must be 8+ chars and contain at least 1 number.
                </div>
              ) : null}
            </Field>

            {/* friction: ambiguous button label */}
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button className="btn" data-testid="btn-proceed" onClick={onContinueStep1}>
                Proceed
              </button>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="grid">
            <Field label="Phone" hint="Include country code" error={errors.phone}>
              <Input data-testid="phone" value={phone} onChange={(e)=>setPhone(e.target.value)} placeholder="+92 300 1234567" />
            </Field>

            <div className="row" style={{ justifyContent: "space-between" }}>
              <button className="btn2" data-testid="btn-back" onClick={()=>setStep(1)} disabled={busy}>Back</button>
              <button className="btn" data-testid="btn-send-otp" onClick={onSendOtp} disabled={busy}>
                {busy ? "Sending..." : "Send OTP"}
              </button>
            </div>

            <Field label="OTP" hint="6 digits" error={errors.otp}>
              <Input data-testid="otp" value={otp} onChange={(e)=>setOtp(e.target.value)} placeholder="123456" />
            </Field>

            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button className="btn" data-testid="btn-continue" onClick={onContinueStep2} disabled={busy}>
                Continue
              </button>
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="grid">
            <Field label="First name" error={errors.first}>
              <Input data-testid="first" value={first} onChange={(e)=>setFirst(e.target.value)} placeholder="First name" />
            </Field>
            <Field label="Last name" error={errors.last}>
              <Input data-testid="last" value={last} onChange={(e)=>setLast(e.target.value)} placeholder="Last name" />
            </Field>

            <Field label="Country">
              <Select data-testid="country" value={country} onChange={(e)=>setCountry(e.target.value)}>
                <option value="PK">Pakistan</option>
                <option value="AE">UAE</option>
                <option value="GB">UK</option>
                <option value="US">USA</option>
              </Select>
            </Field>

            <Field label="ID Number" hint="(what is this?)" error={errors.idNumber}>
              <Input data-testid="idNumber" value={idNumber} onChange={(e)=>setIdNumber(e.target.value)} placeholder="e.g. CNIC / Passport" />
            </Field>

            <div className="row" style={{ justifyContent: "space-between" }}>
              <button className="btn2" data-testid="btn-back" onClick={()=>setStep(2)} disabled={busy}>Back</button>
              <button className="btn" data-testid="btn-finish" onClick={onFinish} disabled={busy}>
                {busy ? "Finishing..." : "Finish Signup"}
              </button>
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="grid" style={{ textAlign: "center", padding: 12 }}>
            <div style={{ fontSize: 28, fontWeight: 800 }}>✅ Signup Complete</div>
            <div className="muted">This is the success page. The agent should reach here.</div>
            <div className="row" style={{ justifyContent: "center" }}>
              <button className="btn2" onClick={()=>{ setStep(1); sentOtpRef.current=false; setOtp(""); setIdNumber(""); }}>
                Restart
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="card small muted">
        Tip: The runner expects stable selectors using <span className="code">data-testid</span>.
        The friction points are intentional to produce a strong report.
      </div>
    </div>
  );
}
