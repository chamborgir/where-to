import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import { CATS, OPTS, WHERE_DEFAULT, WHERE, WHEN, CITY } from "./data";
import "./App.css";

const Icon = ({ n, size = 20 }) => {
    const u = `url("https://api.iconify.design/lucide/${n}.svg")`;
    return (
        <span
            className="ic"
            aria-hidden="true"
            style={{
                width: size,
                height: size,
                WebkitMaskImage: u,
                maskImage: u,
                WebkitMaskRepeat: "no-repeat",
                maskRepeat: "no-repeat",
                WebkitMaskPosition: "center",
                maskPosition: "center",
                WebkitMaskSize: "contain",
                maskSize: "contain",
            }}
        />
    );
};

export default function App() {
    const [step, setStep] = useState(0); // 0 cat, 1 what, 2 where, 3 when, 4 result
    const [cat, setCat] = useState(null);
    const [pick, setPick] = useState(null);
    const [where, setWhere] = useState(null);
    const [when, setWhen] = useState(null);
    const [saved, setSaved] = useState([]);
    const [text, setText] = useState("");
    const [gone, setGone] = useState(null);
    const [ai, setAi] = useState(false);
    const [note, setNote] = useState("");
    const [sug, setSug] = useState([]);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    const [why, setWhy] = useState("");
    const t = useRef();

    useEffect(() => {
        (async () => {
            const {
                data: { session },
            } = await supabase.auth.getSession();
            if (!session) await supabase.auth.signInAnonymously();
            const { data } = await supabase
                .from("custom_options")
                .select("*")
                .order("created_at");
            setSaved(data ?? []);
        })();
    }, []);

    const mine = saved.filter((s) => s.category === cat);
    const pool = cat ? [...OPTS[cat], ...mine.map((s) => s.label)] : [];
    const places = WHERE[pick] ?? WHERE_DEFAULT[cat] ?? [];
    const rand = (a) => a[Math.floor(Math.random() * a.length)];

    async function add() {
        const label = text.trim();
        if (!label) return;
        const { data, error } = await supabase
            .from("custom_options")
            .insert({ category: cat, label })
            .select()
            .single();
        if (!error) {
            setSaved((s) => [...s, data]);
            setText("");
        }
    }
    async function del(id) {
        await supabase.from("custom_options").delete().eq("id", id);
        setSaved((s) => s.filter((x) => x.id !== id));
        setGone(null);
    }
    const reset = () => {
        setStep(0);
        setCat(null);
        setPick(null);
        setWhere(null);
        setWhen(null);
        setWhy("");
    };
    const choose = (v) => {
        setPick(v);
        setWhere(null);
        setStep(2);
    };

    const tap = (s) => {
        clearTimeout(t.current);
        t.current = setTimeout(() => choose(s.label), 250);
    };
    const kill = (s) => {
        clearTimeout(t.current);
        setGone(s.id);
        setTimeout(() => del(s.id), 220);
    };

    const back = step === 1 ? reset : () => setStep(step - 1);
    const summary = [
        [step >= 2 && pick, "tag"],
        [step >= 3 && where, "map-pin"],
        [step >= 4 && when, "clock"],
    ];

    async function ask() {
        setBusy(true);
        setErr("");
        setSug([]);
        try {
            const {
                data: { session },
            } = await supabase.auth.getSession();
            const r = await fetch("/api/suggest", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${session?.access_token}`,
                },
                body: JSON.stringify({
                    note,
                    city: CITY,
                    now: new Date().toString(),
                    saved: saved.map((s) => s.label),
                }),
            });
            if (!r.ok) throw new Error();
            const { items } = await r.json();
            setSug(items);
            if (!items.length) setErr("No ideas came back. Try again.");
        } catch {
            setErr("Couldn’t get ideas. Try again.");
        }
        setBusy(false);
    }
    const applySug = (s) => {
        setCat(s.cat);
        setPick(s.pick);
        setWhere(s.where);
        setWhen(s.when);
        setWhy(s.why);
        setStep(4);
        setAi(false);
        setSug([]);
    };

    return (
        <main>
            <header>
                {step > 0 && step < 4 ? (
                    <button
                        className="icon-btn"
                        aria-label="Back"
                        onClick={back}
                    >
                        <Icon n="arrow-left" />
                    </button>
                ) : (
                    <span className="icon-btn" />
                )}
                <h1>{/* <Icon n="compass" size={22} /> */}</h1>
                <span className="icon-btn" />
            </header>

            {step >= 2 && (
                <div className="sel">
                    {summary.map(
                        ([v, ic], i) =>
                            v && (
                                <span key={i}>
                                    <Icon n={ic} size={14} /> {v}
                                </span>
                            ),
                    )}
                </div>
            )}

            <div className="bar">
                <i style={{ width: `${(step + 1) * 20}%` }} />
            </div>

            {step === 0 && (
                <>
                    <h2>What's the plan?</h2>
                    <div className="grid">
                        {Object.entries(CATS).map(([k, c]) => (
                            <button
                                key={k}
                                onClick={() => {
                                    setCat(k);
                                    setStep(1);
                                }}
                            >
                                <span className="tile">
                                    <Icon n={c.icon} size={26} />
                                </span>
                                {c.q}
                            </button>
                        ))}
                    </div>
                    {!ai ? (
                        <button
                            className="primary ai-btn"
                            onClick={() => setAi(true)}
                        >
                            <Icon n="sparkles" /> Ask AI
                        </button>
                    ) : (
                        <div className="ai">
                            <input
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                onKeyDown={(e) =>
                                    e.key === "Enter" && !busy && ask()
                                }
                                placeholder="Mood, budget, weather… (optional)"
                                maxLength={200}
                            />
                            <button
                                className="primary"
                                disabled={busy}
                                onClick={ask}
                            >
                                <Icon n={busy ? "loader" : "sparkles"} />{" "}
                                {busy ? "Thinking…" : "Suggest"}
                            </button>
                            {err && <p className="hint">{err}</p>}
                            {sug.map((s, i) => (
                                <button
                                    key={i}
                                    className="sug"
                                    onClick={() => applySug(s)}
                                >
                                    <span className="tile">
                                        <Icon n={CATS[s.cat].icon} />
                                    </span>
                                    <span>
                                        <strong>{s.pick}</strong>
                                        <small>
                                            {s.where} · {s.when}
                                        </small>
                                        <small>{s.why}</small>
                                    </span>
                                </button>
                            ))}
                        </div>
                    )}
                </>
            )}

            {step === 1 && (
                <>
                    <h2>{CATS[cat].q}</h2>
                    <button
                        className="primary"
                        onClick={() => choose(rand(pool))}
                    >
                        <Icon n="dices" /> Surprise me
                    </button>
                    <div className="chips">
                        {OPTS[cat].map((o) => (
                            <button key={o} onClick={() => choose(o)}>
                                {o}
                            </button>
                        ))}
                        {mine.map((s) => (
                            <button
                                key={s.id}
                                className={`mine${gone === s.id ? " gone" : ""}`}
                                onClick={() => tap(s)}
                                onDoubleClick={() => kill(s)}
                            >
                                {s.label}
                            </button>
                        ))}
                    </div>
                    <div className="add">
                        <input
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && add()}
                            placeholder="Add your own place, food, activity…"
                            maxLength={60}
                        />
                        <button
                            className="primary"
                            aria-label="Save"
                            onClick={add}
                        >
                            <Icon n="plus" />
                        </button>
                    </div>
                    {mine.length > 0 && (
                        <p className="hint">Double-tap pink items to remove</p>
                    )}
                </>
            )}

            {step === 2 && (
                <>
                    <h2>Where to {pick}?</h2>
                    <div className="chips">
                        {places.map((p) => (
                            <button
                                key={p}
                                onClick={() => {
                                    setWhere(p);
                                    setStep(3);
                                }}
                            >
                                {p}
                            </button>
                        ))}
                    </div>
                    <button
                        className="primary"
                        onClick={() => {
                            setWhere(rand(places));
                            setStep(3);
                        }}
                    >
                        <Icon n="dices" /> Surprise me
                    </button>
                </>
            )}

            {step === 3 && (
                <>
                    <h2>When?</h2>
                    <div className="chips">
                        {WHEN.map((w) => (
                            <button
                                key={w}
                                onClick={() => {
                                    setWhen(w);
                                    setStep(4);
                                }}
                            >
                                {w}
                            </button>
                        ))}
                    </div>
                </>
            )}

            {step === 4 && (
                <>
                    <h2>Your plan</h2>
                    <div className="result">
                        {why && <p className="why">{why}</p>}

                        <span className="tile">
                            <Icon n={CATS[cat].icon} size={28} />
                        </span>
                        <strong>{pick}</strong>
                        <p>
                            <Icon n="map-pin" size={16} /> {where}
                        </p>
                        <p>
                            <Icon n="clock" size={16} /> {when}
                        </p>
                    </div>
                    <div className="dock">
                        <button
                            onClick={() => {
                                setPick(rand(pool));
                                setWhere(null);
                                setStep(2);
                            }}
                        >
                            <Icon n="dices" /> Re-roll
                        </button>
                        <button className="primary" onClick={reset}>
                            <Icon n="rotate-ccw" /> Start over
                        </button>
                    </div>
                </>
            )}
        </main>
    );
}
