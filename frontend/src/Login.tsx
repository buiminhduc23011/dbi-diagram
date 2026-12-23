import { useEffect, useState } from "react";
import { Alert, Button, Divider, Form, Input } from "antd";
import {
  ArrowRight,
  KeyRound,
  UserRound,
  Cpu,
  Globe,
  Check,
  X,
  ScanLine,
  Database,
  Webhook,
  PackageCheck,
  RotateCcw,
  Moon,
  Sun,
} from "lucide-react";
import { http } from "./api/session";
import { useTheme } from "./theme/useTheme";
import { useI18n } from "./i18n";
import { LanguageSwitch } from "./components/LanguageSwitch";
import "./login.css";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );
}

export function Login() {
  const { t } = useI18n();
  const params = new URLSearchParams(location.search);
  const path = params.get("returnUrl") || "/projects";
  const destination =
    path.startsWith("/") &&
    !Array.from(path).some((ch) => ch.charCodeAt(0) < 32) &&
    !/[\\]/.test(path) &&
    !path.startsWith("//")
      ? path
      : "/projects";
  const errors: Record<string, string> = {
    email_blocked: "This email is blocked from signing up.",
    account_blocked: "Your account has been temporarily blocked by an administrator.",
    google_failed: "Google did not confirm the sign-in.",
    google_unconfigured: "The server has not configured Google sign-in.",
    session_expired: "Your session has expired.",
  };
  const code = params.get("error") ?? "";
  const [error, setError] = useState(
    Object.hasOwn(errors, code) ? errors[code] : "",
  );

  const { dark, toggle } = useTheme();
  const [google, setGoogle] = useState(true);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    document.title = t("Sign in") + " · Flow Studio";
    void http
      .get("/auth/providers")
      .then((r) => setGoogle(r.data.google))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="login-screen">
      <section className="login-side" aria-labelledby="welcome">
        <header>
          <div className="login-brand">
            <img src="/icon.png" alt="DBI" />
            Flow Studio
          </div>
          <div className="login-header-actions">
            <LanguageSwitch compact />
            <Button
              type="text"
              aria-label={dark ? t("Light theme") : t("Dark theme")}
              onClick={toggle}
              icon={dark ? <Sun size={19} /> : <Moon size={19} />}
            />
          </div>
        </header>
        <div className="login-form">
          <h1 id="welcome">{t("Sign in")}</h1>
          <p>{t("Open your workspace in Flow Studio.")}</p>
          {error && (
            <Alert role="alert" showIcon type="error" message={t(error)} />
          )}
          {google && (
            <>
              <Button
                className="google-btn"
                size="large"
                block
                icon={<GoogleIcon />}
                href={
                  "/api/auth/google/login?returnUrl=" +
                  encodeURIComponent(destination)
                }
              >
                {t("Continue with Google")}
              </Button>
              <Divider plain>
                {t("or use an administrator account")}
              </Divider>
            </>
          )}
          <Form
            layout="vertical"
            requiredMark={false}
            onFinish={async (values) => {
              if (pending) return;
              setError("");
              setPending(true);
              try {
                await http.post("/auth/admin/login", values);
                location.replace(destination);
              } catch (e: any) {
                setPending(false);
                setError(
                  e.response?.status === 429
                    ? "You have tried signing in too many times. Please try again in 15 minutes."
                    : e.response?.status === 401
                      ? "Incorrect username or password."
                      : "Could not connect to the server. Check your network and try again.",
                );
              }
            }}
          >
            <Form.Item
              name="username"
              label={t("Username")}
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: t("Enter your username."),
                },
              ]}
            >
              <Input
                prefix={<UserRound size={17} />}
                size="large"
                autoComplete="username"
                placeholder={t("Enter username")}
              />
            </Form.Item>
            <Form.Item
              name="password"
              label={t("Password")}
              rules={[
                { required: true, message: t("Enter your password.") },
              ]}
            >
              <Input.Password
                size="large"
                prefix={<KeyRound size={17} />}
                autoComplete="current-password"
                placeholder={t("Enter password")}
              />
            </Form.Item>
            <Button
              type="primary"
              size="large"
              htmlType="submit"
              block
              loading={pending}
            >
              {t("Sign in")} <ArrowRight size={17} />
            </Button>
          </Form>
        </div>
        <footer>
          DBI <span /> Flow Studio
        </footer>
      </section>
      <Demo />
    </main>
  );
}

function Demo() {
  const { t } = useI18n();
  const [api, setApi] = useState(false);
  const Start = api ? Webhook : ScanLine;
  const Step = api ? Globe : Cpu;
  const Success = api ? Database : PackageCheck;
  const Fail = api ? RotateCcw : X;
  return (
    <section className="login-demo" aria-label={t("Diagram example")}>
      <div className="demo-inner">
        <div className="demo-switch">
          <button
            type="button"
            aria-pressed={!api}
            onClick={() => setApi(false)}
          >
            <Cpu size={16} />
            {t("Automation")}
          </button>
          <button type="button" aria-pressed={api} onClick={() => setApi(true)}>
            <Globe size={16} />
            {t("API integration")}
          </button>
        </div>
        <div className="demo-diagram" key={String(api)}>
          <svg viewBox="0 0 560 440" fill="none" aria-hidden="true">
            <defs>
              <marker
                id="arr"
                viewBox="0 0 10 10"
                markerWidth="5"
                markerHeight="5"
                refX="9"
                refY="5"
                orient="auto"
              >
                <path d="M0 0L10 5L0 10Z" fill="#b6d4ff" />
              </marker>
            </defs>
            <g stroke="#94b9ff" strokeWidth="2" markerEnd="url(#arr)">
              <path d="M280 58V111" />
              <path d="M280 175V225" />
              <path d="M194 277H133Q113 277 113 297V366" />
              <path d="M366 277H427Q447 277 447 297V366" />
            </g>
            <g
              className="demo-signals"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray="4 72"
            >
              <path d="M280 58V111 M280 175V225" stroke="white" />
              <path d="M194 277H133Q113 277 113 297V366" stroke="#6ef4c5" />
              <path d="M366 277H427Q447 277 447 297V366" stroke="#ffc6bd" />
            </g>
            <path
              d="M277 223Q280 221 283 223L372 273Q379 277 372 281L283 331Q280 333 277 331L188 281Q181 277 188 273Z"
              fill="#fff1ce"
              stroke="#ffcb70"
              strokeWidth="2"
            />
            {[
              [280, 58],
              [280, 175],
              [185, 277],
              [375, 277],
            ].map(([cx, cy]) => (
              <circle
                key={cx + "-" + cy}
                cx={cx}
                cy={cy}
                r="5"
                fill="#2759cd"
                stroke="white"
                strokeWidth="2.5"
              />
            ))}
          </svg>
          <div className="demo-block demo-start">
            <Start />
            {api ? t("Receive webhook") : t("Scan product barcode")}
          </div>
          <div className="demo-block demo-task">
            <i>
              <Step />
            </i>
            <div>
              {api ? t("Sync order") : t("Inspect product")}
              <small>{api ? "POST /orders" : t("PLC • Station 01")}</small>
            </div>
          </div>
          <strong>{api ? "HTTP 200?" : t("Passed?")}</strong>
          <div className="demo-branch good">
            <Check />
            {api ? "200 OK" : t("Pass")}
          </div>
          <div className="demo-branch bad">
            <X />
            {api ? t("Error") : t("Fail")}
          </div>
          <div className="demo-block demo-pass">
            <i>
              <Success />
            </i>
            {api ? t("Save result") : t("Pack product")}
          </div>
          <div className="demo-block demo-fail">
            <i>
              <Fail />
            </i>
            {api ? t("Retry") : t("Reject product")}
          </div>
        </div>
        <div className="demo-caption" aria-live="polite">
          <h2>
            {api
              ? t("Sync orders through an API")
              : t("Quality control with PLC")}
          </h2>
          <p>
            {api
              ? t(
                  "Follow requests from webhook to database and simulate how failures are handled.",
                )
              : t(
                  "Draw the operational flow, check each branch and simulate before going live on the line.",
                )}
          </p>
        </div>
      </div>
    </section>
  );
}
