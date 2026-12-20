import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ArrowRight,
  ArrowDown,
  Orbit,
  UserRound,
  Layers,
  Clock3,
  FileText,
  ShieldCheck,
  Wallet,
  ChevronDown,
  Menu,
  X,
  Plus,
  Trash2,
  Check,
  Send,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "./style.css";
import { FreighterWallet } from "./FreighterWallet";

const rate = 85;
const chapters = [
  [
    "Overview",
    "Payments",
    "beyond borders.",
    "Let your AI agent pay freelancers in USDC on Stellar. You decide when each milestone gets paid.",
  ],
  [
    "The project",
    "One project.",
    "Two currencies.",
    "Riya designs logos in India. Her client holds USDC and wants to pay ₹5,000 in two stages.",
  ],
  [
    "AI agent",
    "Start with",
    "a message.",
    "“Pay Riya ₹2,000 for the concepts and ₹3,000 for the finished logo.”",
  ],
  [
    "Conversion",
    "Check the",
    "exchange rate.",
    "At ₹85 per USDC, Riya’s ₹5,000 project costs about 58.82 USDC. Try your own amount.",
  ],
  [
    "Escrow",
    "Fund both",
    "milestones.",
    "The client deposits the full amount in escrow. Riya can see the funds are reserved before she starts.",
  ],
  [
    "Approval",
    "Approve the",
    "first delivery.",
    "Riya shares her concepts. The client approves ₹2,000 for release. The remaining ₹3,000 stays in escrow.",
  ],
  [
    "Payout",
    "From USDC",
    "to rupees.",
    "Riya receives the first payout in India. Once the client approves her final logo, the second payment follows.",
  ],
  [
    "Get started",
    "Your turn",
    "to send.",
    "Try the simulated payment flow. Choose a payee, set up milestones and track each release.",
  ],
];
const links = [
  ["", "Home"],
  ["create", "Create payment"],
  ["timeline", "Timeline"],
  ["approvals", "Approvals"],
];
const money = (amount: number) =>
  "₹" + amount.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const states = ["Awaiting submission", "In review", "Released", "Paid out"];
type Step = { name: string; amount: number; status: number; proof: string };
type Payment = { id: string; payee: string; steps: Step[]; events: string[] };
function entry(action: string) {
  return (
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) +
    " · " +
    action
  );
}
function payment(payee: string, steps: Step[]): Payment {
  return {
    id: crypto.randomUUID(),
    payee,
    steps,
    events: [entry("Escrow funded by payer")],
  };
}
function step(name = "", amount = 0): Step {
  return { name, amount, status: 0, proof: "" };
}
function initial(): Payment[] {
  const saved = localStorage.getItem("arch402-preview-v1");
  if (saved) return JSON.parse(saved);
  const sample = payment("Riya", [
    {
      ...step("Logo concepts", 2000),
      proof: "Three initial logo concepts delivered",
      status: 1,
    },
    step("Final artwork", 3000),
  ]);
  sample.events.unshift(entry("Riya submitted Logo concepts"));
  return [sample];
}
function Home({ payments }: { payments: Payment[] }) {
  const [index, set] = useState(0);
  const [amount, change] = useState("100");
  const root = useRef<HTMLElement>(null);
  const visual = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const main = root.current!,
      host = visual.current!;
    const sections = Array.from(main.querySelectorAll("section"));
    let progress = 0;
    function scroll() {
      const position = window.scrollY;
      let i = 0;
      while (i < sections.length - 1 && position >= sections[i + 1].offsetTop)
        i++;
      const start = sections[i].offsetTop;
      const next = sections[i + 1];
      progress = next
        ? i + Math.max(0, (position - start) / (next.offsetTop - start))
        : i;
      const current = Math.round(progress);
      const offset = position - sections[current].offsetTop;
      main.style.setProperty("--offset", offset * 0.88 + "px");
      main.style.setProperty(
        "--fade",
        String(
          Math.min(1, Math.max(0, (0.5 - Math.abs(progress - current)) * 5)),
        ),
      );
      set(current);
      main.style.setProperty("--progress", String(progress / 7));
    }
    scroll();
    window.addEventListener("scroll", scroll);
    window.addEventListener("resize", scroll);
    let cleanup: (() => void) | undefined;
    import("./scene")
      .then(({ mount }) => {
        if (host.isConnected) cleanup = mount(host, () => progress);
      })
      .catch(() => host.classList.add("fallback"));
    return () => {
      cleanup?.();
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("resize", scroll);
    };
  }, []);
  function go(i: number) {
    root.current?.querySelectorAll("section")[i].scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion:reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  const held = payments
    .flatMap((p) => p.steps)
    .reduce((sum, s) => sum + (s.status < 2 ? s.amount : 0), 0);
  const inr = Math.round(Number(amount) * rate * 100) / 100;
  return (
    <main className="home" ref={root}>
      <div
        ref={visual}
        className="visual"
        data-step={index}
        aria-hidden="true"
      />
      {chapters.map(([label, title, accent, description], i) => (
        <section key={label} className={i === index ? "present" : ""}>
          <div className="copy">
            <span className="eyebrow">
              <Orbit size={16} />
              {i === 0 ? "Stellar Testnet · Simulation" : label}
            </span>
            <h1>
              {title}
              <br />
              <span>{accent}</span>
            </h1>
            <p>{description}</p>
            {(i === 0 || i === 7) && (
              <div className="actions">
                <a className="pill" href="#create">
                  Create payment <ArrowRight size={18} />
                </a>
                <button className="tour" onClick={() => go(i === 0 ? 1 : 0)}>
                  {i === 0 ? "How it works" : "Back to top"}{" "}
                  <ChevronDown size={18} />
                </button>
              </div>
            )}
            {i === 2 && (
              <div className="reply">
                <Check size={18} /> Two milestones · ₹5,000 total
              </div>
            )}
            {i === 4 && (
              <div className="reply">
                <ShieldCheck size={20} /> ₹5,000 reserved in escrow
              </div>
            )}
            {i === 5 && (
              <div className="reply">
                <Check size={18} /> ₹2,000 released · ₹3,000 held
              </div>
            )}
            {i === 6 && (
              <div className="reply">
                <Wallet size={18} /> Bank or QR payout
              </div>
            )}
            {i === 7 && (
              <a className="balance" href="#timeline">
                Simulated escrow balance · {money(held)}{" "}
                <ArrowUpRight size={16} />
              </a>
            )}
            {i === 3 && (
              <form
                className="quote glass"
                onSubmit={(e) => {
                  e.preventDefault();
                  location.hash = "create/" + inr;
                }}
              >
                <label>
                  You send
                  <div className="currency">
                    <input
                      type="number"
                      aria-label="USDC amount"
                      min=".01"
                      max="11764705"
                      step=".01"
                      required
                      value={amount}
                      onChange={(e) => change(e.target.value)}
                    />
                    <b>
                      <span>$</span> USDC
                    </b>
                  </div>
                </label>
                <div className="divider">
                  <ArrowDown size={22} />
                </div>
                Recipient gets
                <div className="currency">
                  <output>{money(inr)}</output>
                  <b>
                    <span>₹</span> INR
                  </b>
                </div>
                <small>1 USDC = ₹{rate} · Simulated</small>
                <button className="pill">
                  Continue <ArrowRight size={16} />
                </button>
              </form>
            )}
          </div>
        </section>
      ))}
      <footer>
        <button onClick={() => go((index + 1) % 8)} className="advance">
          <ArrowDown size={16} />
          {index === 7 ? "Back to top" : "Scroll to explore"}
        </button>
        <div className="chapters">
          {chapters.map(([name], i) => (
            <button
              key={name}
              aria-label={name}
              title={name}
              aria-current={index === i}
              onClick={() => go(i)}
            />
          ))}
        </div>
        <span>
          0{index + 1} <em>/ 08</em>
        </span>
      </footer>
    </main>
  );
}
function Illustration({ chapter }: { chapter: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = ref.current!;
    let dispose: (() => void) | undefined;
    let active = true;
    import("./scene")
      .then(({ mount }) => {
        if (active) dispose = mount(host, () => chapter);
      })
      .catch(() => host.classList.add("fallback"));
    return () => {
      active = false;
      dispose?.();
    };
  }, [chapter]);
  return (
    <div
      className="illustration"
      ref={ref}
      data-step={chapter}
      aria-hidden="true"
    />
  );
}
function Create({
  save,
  amount,
}: {
  save: (p: Payment) => void;
  amount: number;
}) {
  const [steps, set] = useState([
    step("", amount > 0 && amount <= 999999999 ? amount : 0),
  ]);
  const total =
    steps.reduce((sum, s) => sum + Math.round(s.amount * 100), 0) / 100;
  function edit(i: number, value: Partial<Step>) {
    set(steps.map((s, j) => (j === i ? { ...s, ...value } : s)));
  }
  return (
    <form
      className="workspace"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        save(
          payment(
            String(data.get("payee")).trim(),
            steps.map((s) => ({ ...s, name: s.name.trim() })),
          ),
        );
      }}
    >
      <section className="sheet">
        <label>
          <span className="label">
            <UserRound /> Payee
          </span>
          <input
            required
            name="payee"
            pattern=".*\S.*"
            placeholder="Name or wallet address"
            maxLength={80}
          />
        </label>
        <h3>
          <Layers /> Milestones <small>{steps.length} of 5</small>
        </h3>
        {steps.map((s, i) => (
          <div className="row item" key={i}>
            <span className="number">{i + 1}</span>
            <input
              required
              pattern=".*\S.*"
              maxLength={80}
              aria-label={"Milestone " + (i + 1)}
              placeholder="Deliverable"
              value={s.name}
              onChange={(e) => edit(i, { name: e.target.value })}
            />
            <input
              required
              aria-label="Amount in INR"
              type="number"
              min=".01"
              max="999999999"
              step=".01"
              placeholder="₹ INR"
              value={s.amount || ""}
              onChange={(e) => edit(i, { amount: Number(e.target.value) })}
            />
            {steps.length > 1 && (
              <button
                className="remove"
                type="button"
                aria-label="Remove milestone"
                onClick={() => set(steps.filter((_, j) => i !== j))}
              >
                <Trash2 size={18} />
              </button>
            )}
          </div>
        ))}
        {steps.length < 5 && (
          <button
            className="add"
            type="button"
            onClick={() => set([...steps, step()])}
          >
            <Plus size={16} />
            Add milestone
          </button>
        )}
      </section>
      <aside className="sheet summary">
        <Illustration chapter={0} />
        <div className="caption">Payment total</div>
        <strong aria-live="polite">{money(total)}</strong>
        <div className="converted">≈ {(total / rate).toFixed(2)} USDC</div>
        <div className="line">
          Sample rate <span>1 USDC = ₹{rate}</span>
        </div>
        <div className="line">
          Milestones <span>{steps.length}</span>
        </div>
        <button className="pill">
          Simulate funding <ArrowRight size={16} />
        </button>
      </aside>
    </form>
  );
}
function App() {
  const [route, navigate] = useState(location.hash.slice(1));
  const [open, toggle] = useState(false);
  const [payments, update] = useState(initial);
  useEffect(() => {
    function change() {
      navigate(location.hash.slice(1));
      toggle(false);
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    localStorage.setItem("arch402-preview-v1", JSON.stringify(payments));
  }, [payments]);
  const [page, id] = route.split("/");
  const current = links.find((l) => l[0] === page) ?? links[0];
  const selected = payments.find((p) => p.id === id) ?? payments[0];
  const review = page === "approvals";
  const pending = payments.flatMap((p) =>
    p.steps.filter((s) => s.status === 1),
  ).length;
  function changeStep(
    p: Payment,
    i: number,
    status: number,
    action: string,
    proof = "",
  ) {
    update(
      payments.map((item) =>
        item.id === p.id
          ? {
              ...item,
              events: [entry(action + " · " + p.steps[i].name), ...item.events],
              steps: item.steps.map((s, j) =>
                j === i ? { ...s, status, proof: proof || s.proof } : s,
              ),
            }
          : item,
      ),
    );
  }
  function details(p: Payment) {
    return (
      <section className="sheet" key={p.id}>
        <div className="person">
          <span className="avatar">{p.payee.slice(0, 1).toUpperCase()}</span>
          <div>
            <small>Payee</small>
            <h2>{p.payee}</h2>
          </div>
          {review ? (
            <a href={"#timeline/" + p.id}>
              Timeline <ArrowUpRight size={16} />
            </a>
          ) : (
            <div className="total">
              <small>Payment total</small>
              {money(p.steps.reduce((sum, s) => sum + s.amount, 0))}
            </div>
          )}
        </div>
        {!review && (
          <>
            <div className="meter">
              {p.steps.map((s, i) => (
                <span key={i}>
                  <i style={{ width: (s.status / 3) * 100 + "%" }} />
                </span>
              ))}
            </div>
            <h3>
              <Layers />
              Milestones{" "}
              <small>
                {p.steps.filter((s) => s.status === 3).length} of{" "}
                {p.steps.length} paid
              </small>
            </h3>
          </>
        )}
        {p.steps.map((s, i) =>
          review && s.status !== 1 ? null : (
            <article key={i + "-" + s.status}>
              <div className="entry">
                <span className="number">
                  {s.status === 3 ? <Check size={16} /> : i + 1}
                </span>
                <b>{s.name}</b>
                <b>{money(s.amount)}</b>
              </div>
              <span className={"status phase" + s.status}>
                {states[s.status]}
              </span>
              {s.proof && (
                <p className="proof">
                  <FileText size={17} />
                  {s.proof}
                </p>
              )}
              {s.status === 0 && (
                <form
                  className="row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    changeStep(
                      p,
                      i,
                      1,
                      p.payee + " submitted proof",
                      String(new FormData(e.currentTarget).get("proof")),
                    );
                  }}
                >
                  <input
                    aria-label="Evidence"
                    name="proof"
                    required
                    pattern=".*\S.*"
                    placeholder="Evidence or URL"
                  />
                  <button className="pill">
                    <Send size={16} />
                    Submit
                  </button>
                </form>
              )}
              {s.status === 1 &&
                (review ? (
                  <div className="row">
                    <button
                      className="pill"
                      onClick={() =>
                        changeStep(p, i, 2, "Reviewer approved release")
                      }
                    >
                      <Check size={16} />
                      Approve
                    </button>
                    <button
                      onClick={() =>
                        changeStep(p, i, 0, "Reviewer requested changes")
                      }
                    >
                      Reject
                    </button>
                  </div>
                ) : (
                  <a className="review" href={"#approvals/" + p.id}>
                    Review <ArrowUpRight size={16} />
                  </a>
                ))}
              {s.status === 2 && (
                <div className="row">
                  {["Bank", "QR"].map((method) => (
                    <button
                      key={method}
                      onClick={() =>
                        changeStep(p, i, 3, method + " payout simulated")
                      }
                    >
                      {method} payout <ArrowRight size={14} />
                    </button>
                  ))}
                </div>
              )}
            </article>
          ),
        )}
      </section>
    );
  }
  return (
    <div className={current[0] ? "app inside" : "app"}>
      <header>
        <a href="#" className="logo" onClick={() => toggle(false)}>
          <svg
            width="39"
            height="32"
            viewBox="0 0 40 32"
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
          >
            <path d="M3 29V19a16 16 0 0 1 32 0v10M10 29V19a9 9 0 0 1 18 0v10M17 29V19a2 2 0 0 1 4 0v10" />
          </svg>
          Arch402
        </a>
        <nav className={open ? "open" : ""}>
          {links.map(([path, label]) => (
            <a
              className={current[0] === path ? "active" : ""}
              key={path}
              onClick={() => toggle(false)}
              href={"#" + path}
            >
              {label}
            </a>
          ))}
        </nav>
        <a
          href={current[0] && page !== "create" ? "#create" : "#timeline"}
          className="pill"
        >
          {page === "create"
            ? "Timeline"
            : current[0]
              ? "New payment"
              : "Open app"}
          <ArrowUpRight size={17} />
        </a>
        <button
          className="menu"
          aria-label="Menu"
          aria-expanded={open}
          onClick={() => toggle(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </header>
      {current[0] && <FreighterWallet />}
      {!current[0] ? (
        <Home payments={payments} />
      ) : (
        <main className="panel" key={route}>
          <span className="eyebrow">
            <Orbit size={16} />
            Stellar Testnet · SIMULATED
          </span>
          <div className="heading">
            <h1>
              {page === "create"
                ? "Create "
                : review
                  ? "Milestone "
                  : "Payment "}
              <span>
                {page === "create"
                  ? "payment"
                  : review
                    ? "approvals"
                    : "timeline"}
              </span>
            </h1>
            {page === "timeline" && (
              <select
                aria-label="Payment"
                value={selected.id}
                onChange={(e) => (location.hash = "timeline/" + e.target.value)}
              >
                {payments.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.payee} — {p.steps[0].name}
                  </option>
                ))}
              </select>
            )}
          </div>
          {page === "create" ? (
            <Create
              amount={Number(id)}
              save={(p) => {
                update([p, ...payments]);
                location.hash = "timeline/" + p.id;
              }}
            />
          ) : review ? (
            <div className="workspace">
              <div className="queue">
                {pending ? (
                  payments
                    .filter((p) => p.steps.some((s) => s.status === 1))
                    .sort((a, b) => Number(b.id === id) - Number(a.id === id))
                    .map(details)
                ) : (
                  <section className="sheet empty">
                    <ShieldCheck size={44} />
                    <h2>All caught up</h2>
                    <p>No milestones need review.</p>
                    <a className="pill" href={"#timeline/" + selected.id}>
                      View timeline <ArrowRight size={16} />
                    </a>
                  </section>
                )}
              </div>
              <aside className="sheet summary">
                <Illustration chapter={pending ? 4 : 5} />
                <div className="caption">Awaiting approval</div>
                <strong aria-live="polite">
                  {money(
                    payments
                      .flatMap((p) => p.steps)
                      .reduce(
                        (sum, s) => sum + (s.status === 1 ? s.amount : 0),
                        0,
                      ),
                  )}
                </strong>
                <div className="converted">
                  {pending} {pending === 1 ? "milestone" : "milestones"}
                </div>
                <p>
                  Approving a milestone releases its funds. Rejecting it returns
                  the work for revision.
                </p>
              </aside>
            </div>
          ) : (
            <div className="workspace">
              {details(selected)}
              <aside className="sheet history">
                <Illustration chapter={6} />
                <h3>
                  <Clock3 /> Activity
                </h3>
                {selected.events.map((event, i) => {
                  const [time, ...message] = event.split(" · ");
                  return (
                    <div className="event" key={selected.events.length - i}>
                      <small>{time}</small>
                      {message.join(" · ")}
                    </div>
                  );
                })}
              </aside>
            </div>
          )}
        </main>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
