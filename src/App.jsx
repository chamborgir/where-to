import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import { CATS, OPTS, WHERE_DEFAULT, WHERE, WHEN, CITY, CITY_LL } from "./data";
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
    const [open, setOpen] = useState(false);
    const [mapUrl, setMapUrl] = useState("");
    const [more, setMore] = useState(false);
    const [fromAi, setFromAi] = useState(false);
    const [plans, setPlans] = useState([]);
    const [showSaved, setShowSaved] = useState(false);
    const [justSaved, setJustSaved] = useState(false);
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
            const p = await supabase
                .from("plans")
                .select("*")
                .order("created_at", { ascending: false });
            setPlans(p.data ?? []);
        })();
    }, []);

    useEffect(() => setJustSaved(false), [pick, where, when]);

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
        setMapUrl("");
        setFromAi(false);
        setSug([]);
        setAi(false);
        setNote("");
    };
    const choose = (v) => {
        setPick(v);
        setWhere(null);
        setWhy("");
        setMapUrl("");
        setFromAi(false);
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

    async function savePlan() {
        if (justSaved) return;
        const { data, error } = await supabase
            .from("plans")
            .insert({
                category: cat,
                pick,
                place: where,
                at_time: when,
                why: why || null,
                url: mapUrl || null,
            })
            .select()
            .single();
        if (error) return console.error(error);
        setPlans((p) => [data, ...p]);
        setJustSaved(true);
    }
    function delPlan(id) {
        setGone(id);
        setTimeout(async () => {
            await supabase.from("plans").delete().eq("id", id);
            setPlans((p) => p.filter((x) => x.id !== id));
            setGone(null);
        }, 220);
    }

    const back = step === 1 ? reset : () => setStep(step - 1);
    const summary = [
        [step >= 2 && pick, "tag"],
        [step >= 3 && where, "map-pin"],
        [step >= 4 && when, "clock"],
    ];

    async function ask() {
        if (!note.trim() || busy) return;
        setMore(false);
        setOpen(true);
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
                body: JSON.stringify({ note, city: CITY, ll: CITY_LL }),
            });
            if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
            const { items } = await r.json();
            setSug(items);
            if (!items.length)
                setErr("No matching places found. Try different words.");
        } catch (e) {
            console.error(e);
            setErr("Couldn’t get ideas. Try again.");
        }
        setBusy(false);
    }
    const applySug = (s) => {
        setCat(s.cat);
        setPick(s.pick);
        setWhere(s.place);
        setWhen(s.when);
        setWhy(s.why);
        setMapUrl(s.url || "");
        setFromAi(true);
        setStep(4);
        setOpen(false);
    };
    const backToIdeas = () => {
        setStep(0);
        setOpen(true);
    };

    return (
        <main>
            <header>
                {(step > 0 && step < 4) || (step === 4 && fromAi) ? (
                    <button
                        className="icon-btn"
                        aria-label="Back"
                        onClick={step === 4 ? backToIdeas : back}
                    >
                        <Icon n="arrow-left" />
                    </button>
                ) : (
                    <span className="icon-btn" />
                )}
                <h1>{/* <Icon n="compass" size={22} /> */}</h1>
                <button
                    className="icon-btn"
                    aria-label="Saved plans"
                    onClick={() => setShowSaved(true)}
                >
                    <Icon n="bookmark" />
                    {plans.length > 0 && (
                        <b className="badge">{plans.length}</b>
                    )}
                </button>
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
                                onKeyDown={(e) => e.key === "Enter" && ask()}
                                placeholder="e.g. craving sushi near home"
                                maxLength={200}
                            />
                            <button
                                className="primary"
                                disabled={busy || !note.trim()}
                                onClick={ask}
                            >
                                <Icon n={busy ? "loader" : "sparkles"} />{" "}
                                {busy ? "Thinking…" : "Suggest"}
                            </button>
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
                        <span className="tile">
                            <Icon n={CATS[cat].icon} size={28} />
                        </span>
                        <strong>{pick}</strong>
                        {why && <p className="why">{why}</p>}
                        <p>
                            <Icon n="map-pin" size={16} /> {where}
                        </p>
                        <p>
                            <Icon n="clock" size={16} /> {when}
                        </p>
                        {mapUrl && (
                            <a
                                className="maps"
                                href={mapUrl}
                                target="_blank"
                                rel="noreferrer"
                            >
                                <Icon n="map" size={14} /> Open in Google Maps
                            </a>
                        )}
                    </div>
                    <button
                        className="primary"
                        disabled={justSaved}
                        onClick={savePlan}
                    >
                        <Icon n={justSaved ? "check" : "bookmark"} />{" "}
                        {justSaved ? "Saved" : "Save plan"}
                    </button>
                    <div className="dock">
                        {fromAi ? (
                            <button onClick={backToIdeas}>
                                <Icon n="list" /> Other ideas
                            </button>
                        ) : (
                            <button
                                onClick={() => {
                                    setPick(rand(pool));
                                    setWhere(null);
                                    setWhy("");
                                    setMapUrl("");
                                    setStep(2);
                                }}
                            >
                                <Icon n="dices" /> Re-roll
                            </button>
                        )}
                        <button className="primary" onClick={reset}>
                            <Icon n="rotate-ccw" /> Start over
                        </button>
                    </div>
                </>
            )}

            {showSaved && (
                <div className="page">
                    <div className="page-in">
                        <header>
                            <button
                                className="icon-btn"
                                aria-label="Back"
                                onClick={() => setShowSaved(false)}
                            >
                                <Icon n="arrow-left" />
                            </button>
                            <h1>Saved plans</h1>
                            <span className="icon-btn" />
                        </header>
                        {plans.length === 0 && (
                            <p className="hint">No saved plans yet.</p>
                        )}
                        {plans.map((p) => (
                            <div
                                key={p.id}
                                className={`plan${gone === p.id ? " gone" : ""}`}
                            >
                                <span className="tile">
                                    <Icon n={CATS[p.category]?.icon ?? "tag"} />
                                </span>
                                <span className="plan-body">
                                    <strong>{p.pick}</strong>
                                    {p.place && <small>{p.place}</small>}
                                    {p.at_time && <small>{p.at_time}</small>}
                                    {p.why && <small>{p.why}</small>}
                                    {p.url && (
                                        <a
                                            className="maps"
                                            href={p.url}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            <Icon n="map-pin" size={14} /> Open
                                            in Google Maps
                                        </a>
                                    )}
                                </span>
                                <button
                                    className="icon-btn del"
                                    aria-label="Delete plan"
                                    onClick={() => delPlan(p.id)}
                                >
                                    <Icon n="trash-2" />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {open && (
                <div className="modal" onClick={() => setOpen(false)}>
                    <div
                        className="sheet"
                        role="dialog"
                        aria-modal="true"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="sheet-head">
                            <h3>AI ideas</h3>
                            <button
                                className="icon-btn"
                                aria-label="Close"
                                onClick={() => setOpen(false)}
                            >
                                <Icon n="x" />
                            </button>
                        </div>
                        {busy && (
                            <p className="hint">
                                <Icon n="loader" size={16} /> Thinking…
                            </p>
                        )}
                        {err && !busy && <p className="hint">{err}</p>}
                        {(more ? sug : sug.slice(0, 4)).map((s, i) => (
                            <div key={i} className="sugwrap">
                                <button
                                    className="sug"
                                    onClick={() => applySug(s)}
                                >
                                    <span className="tile">
                                        <Icon n={CATS[s.cat].icon} />
                                    </span>
                                    <span>
                                        <strong>{s.place}</strong>
                                        {s.where && <small>{s.where}</small>}
                                        {s.why && <small>{s.why}</small>}
                                    </span>
                                </button>
                                <a
                                    className="maps"
                                    href={s.url}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    <Icon n="map-pin" size={14} /> Open in
                                    Google Maps
                                </a>
                            </div>
                        ))}
                        {!busy && !more && sug.length > 4 && (
                            <button onClick={() => setMore(true)}>
                                <Icon n="chevron-down" /> Show {sug.length - 4}{" "}
                                more
                            </button>
                        )}
                        {!busy && (
                            <button className="primary" onClick={ask}>
                                <Icon n="refresh-cw" /> Try again
                            </button>
                        )}
                    </div>
                </div>
            )}
        </main>
    );
}
