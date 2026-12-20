import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  Orbit,
  ShieldCheck,
  Wallet,
  Play,
  Menu,
  X,
  Plus,
  Trash2,
  Check,
  Send,
  Globe2,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "./style.css";

const slides = [
  {
    icon: Globe2,
    name: "Global payments",
    hint: "USDC on Stellar",
    title: "AI payments,",
    accent: "across borders.",
    text: "Pay freelancers and merchants worldwide with USDC. Let your AI agent handle each milestone on Stellar.",
  },
  {
    icon: ShieldCheck,
    name: "Secure escrow",
    hint: "Milestone by milestone",
    title: "Fund once,",
    accent: "release in steps.",
    text: "Split the project into milestones. Review the work and approve each release from escrow.",
  },
  {
    icon: Wallet,
    name: "Local payouts",
    hint: "Bank or QR code",
    title: "Send USDC,",
    accent: "pay out locally.",
    text: "Choose a bank account or QR code for each approved payout. Track every step from release to delivery.",
  },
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
function Home() {
  const [index, set] = useState(0);
  const slide = slides[index];
  return (
    <main className="home">
      <section key={index} className="hero">
        <span className="eyebrow">
          <Orbit size={16} /> Powered by Stellar
        </span>
        <h1>
          {slide.title}
          <br />
          <span>{slide.accent}</span>
        </h1>
        <p>{slide.text}</p>
        <div className="actions">
          <a className="pill" href="#create">
            Create payment <ArrowRight size={18} />
          </a>
          <button className="tour" onClick={() => set((index + 1) % 3)}>
            <i>
              <Play size={14} fill="currentColor" />
            </i>
            {index === 0
              ? "How it works"
              : index === 1
                ? "Next step"
                : "Back to start"}
          </button>
        </div>
      </section>
      <footer>
        <div className="features">
          {slides.map(({ icon: Icon, name, hint }, i) => (
            <button
              key={name}
              aria-label={name}
              aria-pressed={i === index}
              onClick={() => set(i)}
            >
              <i>
                <Icon size={22} />
              </i>
              <span>
                {name}
                <small>{hint}</small>
              </span>
            </button>
          ))}
        </div>
        <div className="pager">
          0{index + 1}
          <div className="track">
            <div style={{ width: ((index + 1) * 100) / 3 + "%" }} />
          </div>
          03
          <button aria-label="Previous" onClick={() => set((index + 2) % 3)}>
            <ArrowLeft />
          </button>
          <button aria-label="Next" onClick={() => set((index + 1) % 3)}>
            <ArrowRight />
          </button>
        </div>
      </footer>
    </main>
  );
}
function Create({ save }: { save: (p: Payment) => void }) {
  const [steps, set] = useState([step()]);
  const total =
    steps.reduce((sum, s) => sum + Math.round(s.amount * 100), 0) / 100;
  function edit(i: number, value: Partial<Step>) {
    set(steps.map((s, j) => (j === i ? { ...s, ...value } : s)));
  }
  return (
    <form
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
      <label>
        Payee
        <input
          required
          name="payee"
          pattern=".*\S.*"
          placeholder="Name or wallet address"
          maxLength={80}
        />
      </label>
      <h3>Milestones</h3>
      {steps.map((s, i) => (
        <div className="row" key={i}>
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
        <button type="button" onClick={() => set([...steps, step()])}>
          <Plus size={16} />
          Add milestone
        </button>
      )}
      <article>
        <b>
          {money(total)} ≈ {(total / 85).toFixed(2)} USDC
        </b>
        <small>Sample quote · 1 USDC = ₹85</small>
      </article>
      <button className="pill">
        Simulate funding <ArrowRight size={16} />
      </button>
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
      <section key={p.id}>
        <h2>
          {p.payee} · {money(p.steps.reduce((sum, s) => sum + s.amount, 0))}
        </h2>
        {p.steps.map((s, i) =>
          review && s.status !== 1 ? null : (
            <article key={i + "-" + s.status}>
              <b>
                {s.name} · {money(s.amount)}
              </b>
              <small>{states[s.status]}</small>
              {s.proof && <p>{s.proof}</p>}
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
                  <button>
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
                  <a href="#approvals">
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
        {!review && (
          <>
            <h3>Activity</h3>
            {p.events.map((event, i) => (
              <p className="event" key={i}>
                {event}
              </p>
            ))}
          </>
        )}
      </section>
    );
  }
  return (
    <div className={current[0] ? "app inside" : "app"}>
      <div className="scene" />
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
        <a href={current[0] ? "#create" : "#timeline"} className="pill">
          {current[0] ? "New payment" : "Open app"}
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
      {!current[0] ? (
        <Home />
      ) : (
        <main className="panel" key={route}>
          <span className="eyebrow">SIMULATED · Browser preview</span>
          <h1>{current[1]}</h1>
          {page === "create" ? (
            <Create
              save={(p) => {
                update([p, ...payments]);
                location.hash = "timeline/" + p.id;
              }}
            />
          ) : review ? (
            pending ? (
              payments
                .filter((p) => p.steps.some((s) => s.status === 1))
                .map(details)
            ) : (
              <>
                <p>All caught up. No milestones need review.</p>
                <a href="#timeline">
                  View timeline <ArrowRight size={16} />
                </a>
              </>
            )
          ) : (
            <>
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
              {details(selected)}
            </>
          )}
        </main>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
