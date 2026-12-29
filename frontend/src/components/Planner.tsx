"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { API_CONFIGURED } from "@/lib/api/client";
import { stepErrors, validateForm } from "@/lib/form";
import { tripMax } from "@/lib/weather";
import { candidateScene } from "@/lib/mapData";
import { sharedWarnings } from "@/lib/candidates";
import { routeAreas, useSpotWeather } from "@/lib/spotWeather";
import { useAuth } from "./AuthProvider";
import AddSpot from "./AddSpot";
import CandidateList from "./CandidateList";
import ConditionsForm from "./ConditionsForm";
import MapPanel, { mapStateOf, useEndpointTitles } from "./MemberMap";
import PlanView from "./PlanView";
import { usePlanner, type Step } from "./PlannerProvider";
import SelectionBar from "./SelectionBar";
import StatePanel from "./StatePanel";
import { WeatherCard } from "./SidePanels";
import Mascot from "./art/Mascot";
import TripChips from "./TripChips";
import ViewSwitch from "./ViewSwitch";
import { ListIcon, MapIcon, PencilIcon } from "./icons";
import { SkeletonCard, SkeletonList, fadeIn } from "./Skeleton";
import ui from "./ui.module.css";
import s from "./Planner.module.css";

const PAGE_SIZE = 10;

export default function Planner() {
  const t = useTranslations();
  const auth = useAuth();
  const uid = auth.user?.uid ?? null;
  const {
    step, setStep, form, errors, setErrors, apiError, busy, cands, selection, plan, dirty,
    importing, importError, clearImportError, resuming, loading, blocked, searchCandidates, runPlan, toggle, addSpot, unselect, editStops, restoreStops, editConditions, resetAll,
    attach, conditionStep, returnToSummary, nextConditionStep, prevConditionStep, jumpConditionStep, inProgress, editForm,
  } = usePlanner();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLElement>(null);
  const [candView, setCandView] = useState<"list" | "map">("list");
  const [pageState, setPageState] = useState<{ key: string | null; n: number }>({ key: null, n: 0 });
  const [limitHit, setLimitHit] = useState(false);
  const [fromEdit, setFromEdit] = useState(false);
  useLayoutEffect(() => () => setFromEdit(false), []);
  const restart = () => {
    setFromEdit(true);
    editConditions();
  };
  const titles = useEndpointTitles();
  const pages = Math.max(1, Math.ceil((cands?.candidates.length ?? 0) / PAGE_SIZE));
  const page = pageState.key === (cands?.query_id ?? null) ? Math.min(pageState.n, pages - 1) : 0;
  const candScene = useMemo(() => {
    if (!cands) return null;
    const ids = selection.map((x) => x.place_id);
    const onPage = cands.candidates.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    const shown = new Set(onPage.map((c) => c.place_id));
    const picked = cands.candidates.filter((c) => ids.includes(c.place_id) && !shown.has(c.place_id));
    const spots = selection.flatMap((x) =>
      x.spot ? [{ place_id: x.place_id, name: x.name, location: x.spot.location ? { ...x.spot.location, source: "open_data" as const } : null }] : [],
    );
    return candidateScene({ start: cands.start, end: cands.end, candidates: [...onPage, ...picked, ...spots] }, ids, titles);
  }, [cands, selection, titles, page]);
  const types = useMemo(() => {
    const entries: [string, string | null][] = (cands?.candidates ?? []).map((c) => [c.place_id, c.primary_type]);
    for (const x of selection) if (x.spot) entries.push([x.place_id, x.spot.primary_type]);
    return Object.fromEntries(entries);
  }, [cands, selection]);
  const spotAreas = useSpotWeather(step === "candidates" ? cands : null, selection, form);
  const mapState = mapStateOf(Boolean(auth.member), cands?.map);

  useEffect(() => attach(), [attach]);

  useEffect(() => {
    headingRef.current?.focus();
    window.scrollTo({ top: 0 });
  }, [step]);

  if (loading || !form) {
    return (
      <div className={s.wrap} aria-busy="true">
        <SkeletonCard lines={6} height={420} />
      </div>
    );
  }

  const steps: { key: Step; label: string }[] = [
    { key: "conditions", label: t("steps.conditions") },
    { key: "candidates", label: t("steps.candidates") },
    { key: "plan", label: t("steps.plan") },
  ];
  const current = steps.findIndex((x) => x.key === step);
  const narrow = step === "conditions" ? s.formWidth : "";

  return (
    <div className={s.wrap}>
      {!API_CONFIGURED && <p className={`${ui.bannerWarn} ${narrow}`} role="status">{t("errors.notConnected")}</p>}
      {auth.error && <p className={`${ui.bannerInfo} ${narrow}`} role="status">{t("auth.waitForVerification")}</p>}
      <p className="visually-hidden" role="status">
        {importing ? t("auth.importing") : resuming ? t("candidates.resuming") : ""}
      </p>
      {importError && <div className={`${ui.bannerError} ${narrow}`} role="alert"><span>{importError.message}</span>
        <button type="button" className={ui.soft} onClick={clearImportError}>{t("errors.retry")}</button>
        <button type="button" className={ui.soft} onClick={resetAll}>{t("auth.newQuery")}</button></div>}
      <fieldset disabled={!auth.ready || busy || importing} className={s.flow}>
      <div className={s.stepper}>
        <ol aria-label={t("steps.label")}>
          {steps.map((x, i) => (
            <li
              key={x.key}
              className={i === current ? s.stepActive : i < current ? s.step : s.stepUpcoming}
              aria-current={i === current ? "step" : undefined}
            >
              <span className={s.stepNum}>{i + 1}</span>
              <span>{x.label}</span>
            </li>
          ))}
        </ol>
      </div>

      <h1 className="visually-hidden" tabIndex={-1} ref={headingRef}>
        {steps.find((x) => x.key === step)?.label}
      </h1>

      <div aria-live="assertive" className={narrow || undefined}>
        {apiError && (
          <div className={ui.bannerError} role="alert">
            <span aria-hidden="true">!</span>
            <div>{apiError.message}</div>
          </div>
        )}
      </div>

      {step === "conditions" && (
        <div className={s.formLayout}>
          <ConditionsForm
            key={uid ?? "guest"}
            showHome={!fromEdit}
            value={form}
            onChange={(next) => {
              editForm(next);
              if (Object.keys(errors).length) setErrors(stepErrors(validateForm(next), conditionStep));
            }}
            errors={errors} onSubmit={searchCandidates} busy={blocked}
            step={conditionStep} returning={returnToSummary} onNext={nextConditionStep} onBack={prevConditionStep} onJump={jumpConditionStep} />
        </div>
      )}

      {step === "candidates" && (() => {
        const member = Boolean(auth.member);
        const weather = cands?.weather ?? null;
        const rain: Record<string, number | null> = {};
        for (const x of cands?.candidates ?? []) {
          const a = x.weather_area == null ? undefined : weather?.areas?.[x.weather_area];
          rain[x.place_id] = a ? tripMax(a, form.date, form.depart_time, form.return_time) : null;
        }
        const pick = (id: string) => {
          const c = cands?.candidates.find((x) => x.place_id === id);
          if (c && !blocked) {
            setLimitHit(false);
            toggle(c);
          }
        };
        const remove = (id: string) => {
          if (blocked) return;
          setLimitHit(false);
          unselect(id);
        };
        const all = cands?.candidates ?? [];
        const pageItems = all.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
        const goPage = (n: number) => {
          setPageState({ key: cands?.query_id ?? null, n });
          listRef.current?.focus({ preventScroll: true });
          listRef.current?.scrollIntoView({ block: "start" });
        };
        const routeWeather = routeAreas(cands, selection, spotAreas);
        return (
          <div className={s.candLayout} data-view={mapState === "ready" ? candView : "list"}>
            <div className={s.candTop}>
              <div className={s.candHead}>
                <div className={s.candHeadMain}>
                  <div className={s.candTitleRow}>
                    <span className={s.candArt}>
                      <Mascot size={48} />
                    </span>
                    <h2 className={s.title}>{t("candidates.title")}</h2>
                  </div>
                  <TripChips form={form} />
                </div>
              </div>
              {cands && cands.operation === "partial" && (
                <div className={ui.bannerWarn}>
                  <span aria-hidden="true">!</span>
                  {t("candidates.partial")}
                </div>
              )}
              {mapState === "ready" && (
                <ViewSwitch
                  className={s.candSwitch}
                  label={t("candidates.viewLabel")}
                  value={candView}
                  onChange={setCandView}
                  options={[
                    { value: "list", label: t("candidates.viewList"), icon: <ListIcon /> },
                    { value: "map", label: t("candidates.viewMap"), icon: <MapIcon /> },
                  ]}
                />
              )}
            </div>

            <div className={s.candAside}>
              <div className={s.candEditSlot}>
                <button type="button" className={`${ui.btn} ${s.candEdit}`} onClick={restart}>
                  <PencilIcon size={16} />
                  {t("candidates.editConditions")}
                </button>
              </div>
              {weather && form.date && (
                <div className={s.candWeather}>
                  <WeatherCard weather={weather} areas={routeWeather} date={form.date} depart={form.depart_time} arrive={form.return_time} />
                </div>
              )}
              {cands && (
                <div className={s.candAdd}>
                  <AddSpot
                    ages={form.children.filter((x): x is number => x !== null)}
                    candidates={all}
                    pageSize={PAGE_SIZE}
                    selection={selection}
                    blocked={blocked}
                    onToggleCandidate={(c) => pick(c.place_id)}
                    onAdd={(item) => {
                      if (blocked) return;
                      setLimitHit(false);
                      addSpot(item);
                    }}
                    onRemove={remove}
                    onLimit={() => setLimitHit(true)}
                  />
                </div>
              )}
              {member && mapState === "ready" && (
                <div className={s.candMap}>
                  {cands ? (
                    <MapPanel hints={cands.map} scene={candScene} legend="candidates" />
                  ) : (
                    <SkeletonCard lines={2} height={220} />
                  )}
                </div>
              )}
            </div>

            <div className={s.candMain}>
              <section className={s.candList} ref={listRef} tabIndex={-1} aria-label={t("candidates.listLabel")}>
                {!cands ? (
                  <SkeletonList count={4} />
                ) : (
                  <div className={fadeIn}>
                    {cands.candidates.length === 0 ? (
                      <StatePanel
                        tone="empty"
                        inline
                        title={t(form.endSame ? "candidates.empty" : "candidates.emptyRoute")}
                        description={<p>{t("candidates.emptyHint")}</p>}
                        actions={
                          <button type="button" className={ui.primary} onClick={restart}>
                            {t("candidates.editConditions")}
                          </button>
                        }
                      />
                    ) : (
                      <CandidateList
                        items={pageItems}
                        selected={selection.map((x) => x.place_id)}
                        onToggle={(c) => pick(c.place_id)}
                        onLimit={() => setLimitHit(true)}
                        rain={rain}
                        rainLimit={weather?.threshold_percent}
                        shared={sharedWarnings(all)}
                        pager={pages > 1 ? { page, total: pages, onChange: goPage } : null}
                      />
                    )}
                  </div>
                )}
              </section>
            </div>

            <div className={s.candBar}>
              <SelectionBar
                selection={selection}
                types={types}
                busy={blocked}
                sorting={busy && !resuming}
                limitHit={limitHit && selection.length >= 5}
                onRemove={remove}
                onSort={() => runPlan("sort")}
              />
            </div>
          </div>
        );
      })()}

      {step === "plan" && (
        <PlanView
          plan={plan}
          stops={selection}
          dirty={dirty}
          busy={blocked}
          loading={resuming}
          onStopsChange={(next) => {
            if (!blocked) editStops(next);
          }}
          onRestore={restoreStops}
          onCheck={() => runPlan("check")}
          onBack={() => setStep("candidates")}
        />
      )}

      {step === "conditions" && inProgress && (
        <p className={s.reset}>
          <button type="button" className={`${ui.ghost} ${s.resetBtn}`} onClick={resetAll}>
            {t("planner.resetAll")}
          </button>
        </p>
      )}
      </fieldset>
    </div>
  );
}
