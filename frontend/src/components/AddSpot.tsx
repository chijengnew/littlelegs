"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { api, type Candidate, type Schemas } from "@/lib/api/client";
import { toUiError } from "@/lib/api/problem";
import { areaOf } from "@/lib/candidates";
import PlaceArt from "./art/PlaceArt";
import { MAX_PICKS } from "./CandidateList";
import type { EditStop } from "./PlanView";
import { CheckIcon, ChunkyCloseIcon, PlusIcon } from "./icons";
import ui from "./ui.module.css";
import s from "./AddSpot.module.css";

type Spot = Schemas["SpotItem"];
type Props = {
  ages: number[];
  candidates: Candidate[];
  pageSize: number;
  selection: EditStop[];
  blocked: boolean;
  onToggleCandidate: (c: Candidate) => void;
  onAdd: (item: Spot) => void;
  onRemove: (placeId: string) => void;
  onLimit: () => void;
};

const DEBOUNCE_MS = 300;

export default function AddSpot({ ages, candidates, pageSize, selection, blocked, onToggleCandidate, onAdd, onRemove, onLimit }: Props) {
  const t = useTranslations("addSpot");
  const tc = useTranslations("candidates");
  const root = useTranslations();
  const id = useId();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Spot[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);
  const list = useRef<HTMLUListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const agesKey = ages.join(",");

  useEffect(() => {
    if (items?.length) list.current?.scrollIntoView({ block: "nearest" });
  }, [items]);

  useEffect(() => {
    const query = q.trim();
    if (!query) return;
    const my = ++seq.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const { data, error, response } = await api.POST("/v1/trips/spots/search", {
          body: { q: query, children_ages: agesKey.split(",").map(Number) },
        });
        if (my !== seq.current) return;
        if (data) {
          setItems(data.items);
          setErr(null);
        } else setErr(toUiError(root, error, response.status).message);
      } catch (e) {
        if (my === seq.current) setErr(toUiError(root, e).message);
      } finally {
        if (my === seq.current) setLoading(false);
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [q, agesKey, root]);

  const reset = () => {
    ++seq.current;
    setItems(null);
    setErr(null);
    setLoading(false);
  };
  const order = new Map(selection.map((x, i) => [x.place_id, i + 1]));
  const full = selection.length >= MAX_PICKS;
  const added = selection.filter((x) => x.spot);
  const index = new Map(candidates.map((c, i) => [c.place_id, i]));

  const choose = (it: Spot) => {
    if (blocked) return;
    const i = index.get(it.place_id);
    const cand = i === undefined ? null : candidates[i];
    if (order.has(it.place_id)) {
      if (cand) onToggleCandidate(cand);
      else onRemove(it.place_id);
    } else if (full) onLimit();
    else if (cand) onToggleCandidate(cand);
    else onAdd(it);
  };

  return (
    <section className={`${ui.card} ${s.card}`} aria-labelledby={`${id}-title`}>
      <div className={s.head}>
        <h2 className={s.title} id={`${id}-title`}>
          {t("title")}
        </h2>
        <p className={s.hint}>{t("hint")}</p>
      </div>
      <div className={s.searchBox}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={s.searchIcon}>
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4 4" />
        </svg>
        <input
          ref={input}
          className={`${ui.input} ${s.input}`}
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            if (!e.target.value.trim()) reset();
          }}
          placeholder={t("placeholder")}
          aria-label={t("searchLabel")}
          autoComplete="off"
        />
        {q && (
          <span className={s.clearSlot}>
            <button
              type="button"
              className={ui.removeBtnSmall}
              aria-label={t("clear")}
              onClick={() => {
                setQ("");
                reset();
                input.current?.focus();
              }}
            >
              <ChunkyCloseIcon size={16} />
            </button>
          </span>
        )}
      </div>
      <div aria-live="polite" className={s.live}>
        {err && <p className={ui.error}>{err}</p>}
        {!err && !loading && items?.length === 0 && (
          <div className={s.notFound}>
            <p className={s.notFoundTitle}>{t("notFound")}</p>
            <p className={s.notFoundHint}>
              {t.rich("notFoundHint", {
                link: (chunks) => (
                  <Link href="/feedback" className={s.feedbackLink}>
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          </div>
        )}
      </div>
      {items && items.length > 0 && (
        <ul className={s.results} ref={list} aria-label={t("resultsLabel")}>
          {items.map((it) => {
            const i = index.get(it.place_id);
            const n = order.get(it.place_id) ?? 0;
            const off = it.age === "unsuitable" && n === 0;
            const state = n > 0 ? "picked" : off ? "off" : full ? "full" : "idle";
            const area = areaOf(it.address, it.city);
            return (
              <li
                key={it.place_id}
                className={s.result}
                data-state={state}
                onClick={(e) => {
                  if (!off && !(e.target as HTMLElement).closest("a, button, input, label")) choose(it);
                }}
              >
                <PlaceArt type={it.primary_type} className={s.resultArt} />
                <span className={s.resultText}>
                  <span className={s.resultName}>{it.name}</span>
                  <span className={s.resultMeta}>
                    {area}
                    {i !== undefined && <span className={s.inList}>{t("inList", { n: Math.floor(i / pageSize) + 1 })}</span>}
                  </span>
                </span>
                {off ? (
                  <span className={s.unsuitable}>{t("unsuitable")}</span>
                ) : (
                  <label className={s.pick}>
                    <input
                      type="checkbox"
                      className={s.pickInput}
                      checked={n > 0}
                      disabled={blocked}
                      aria-disabled={state === "full" || undefined}
                      onChange={() => choose(it)}
                      aria-label={tc("select", { name: it.name })}
                    />
                    {n > 0 ? <CheckIcon size={16} /> : full ? null : <PlusIcon size={16} />}
                    <span aria-hidden="true">{n > 0 ? tc("picked", { n }) : full ? tc("pickFull") : tc("pick")}</span>
                  </label>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {added.length > 0 && (
        <div className={s.added}>
          <h3 className={s.addedTitle}>{t("addedTitle")}</h3>
          <ul className={s.addedList}>
            {added.map((x) => (
              <li key={x.place_id} className={s.addedItem}>
                <span className={s.resultText}>
                  <span className={s.resultName}>{x.name}</span>
                  <span className={s.resultMeta}>{areaOf(x.spot?.address, x.spot?.city)}</span>
                </span>
                <button
                  type="button"
                  className={ui.removeBtn}
                  disabled={blocked}
                  onClick={() => onRemove(x.place_id)}
                  aria-label={t("remove", { name: x.name })}
                >
                  <ChunkyCloseIcon size={22} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
