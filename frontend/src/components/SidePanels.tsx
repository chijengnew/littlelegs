"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { Schemas } from "@/lib/api/client";
import { conditionGroup, mainCondition, tripMax, tripTips, type Tip } from "@/lib/weather";
import WeatherArt from "./art/WeatherArt";
import ui from "./ui.module.css";
import s from "./SidePanels.module.css";

type Area = Schemas["WeatherAreaOut"];
type WeatherProps = {
  weather: Schemas["WeatherOut"] | null;
  areas?: Area[];
  date: string;
  depart: string;
  arrive: string;
};

const rank = (a: Area) => (a.roles.includes("start") ? 0 : a.roles.includes("end") ? 2 : 1);

function TipIcon({ code }: { code: Tip["code"] }) {
  const paths: Record<Tip["code"], ReactNode> = {
    thunder: <path d="M13 3 6 13.5h5L10 21l7-10.5h-5Z" />,
    hot: (
      <>
        <path d="M10 13.5V5.5a2 2 0 0 1 4 0v8a4 4 0 1 1-4 0Z" />
        <path d="M12 10v6" />
      </>
    ),
    cold: (
      <>
        <path d="M10 13.5V5.5a2 2 0 0 1 4 0v8a4 4 0 1 1-4 0Z" />
        <path d="M12 14v2" />
      </>
    ),
    uv: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
      </>
    ),
    sunset: (
      <>
        <path d="M7 16a5 5 0 0 1 10 0" />
        <path d="M3 20h18M12 4v4M9.5 6.5 12 9l2.5-2.5M4.9 10.9l1.4 1.4M19.1 10.9l-1.4 1.4" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={s.tipIcon}
    >
      {paths[code]}
    </svg>
  );
}

export function WeatherCard({ weather, areas, date, depart, arrive }: WeatherProps) {
  const t = useTranslations("weather");
  if (!weather) return null;
  const limit = weather.threshold_percent;
  const filter = weather.rain_filter;
  const shown = [...(areas ?? weather.areas ?? [])].sort((a, b) => rank(a) - rank(b));
  const rows = shown.map((a, i) => {
    const condition = mainCondition(a, date, depart, arrive);
    const label = condition && t.has(`conditions.${condition}`) ? t(`conditions.${condition}`) : null;
    const temp =
      a.temp_min != null && a.temp_max != null
        ? t("temp", { min: a.temp_min, max: a.temp_max })
        : a.temp_max != null
          ? t("tempMax", { n: a.temp_max })
          : a.temp_min != null
            ? t("tempMin", { n: a.temp_min })
            : null;
    return {
      key: i,
      area: a,
      name: a.label ?? t(a.roles.includes("start") ? "nearStart" : a.roles.includes("end") ? "nearEnd" : "otherArea"),
      roles: a.roles,
      percent: tripMax(a, date, depart, arrive),
      indoor: filter && a.status === "triggered",
      group: conditionGroup(condition),
      summary: [label, temp].filter(Boolean).join(" "),
    };
  });
  const tips = tripTips(
    rows.map((r) => ({
      name: r.roles.includes("start") ? t("roles.start") : r.roles.includes("end") ? t("roles.end") : r.name,
      area: r.area,
      end: r.roles.includes("end"),
    })),
    date,
    depart,
    arrive,
  );
  const tipText = (tip: Tip) => {
    switch (tip.code) {
      case "thunder":
      case "uv":
        return tip.where ? t(`tips.${tip.code}At`, { where: tip.where.join("、") }) : t(`tips.${tip.code}`);
      case "hot":
      case "cold":
        return t(`tips.${tip.code}`, { n: tip.degrees });
      case "sunset":
        return t("tips.sunset", { time: tip.time });
    }
  };
  const anyIndoor = filter && (weather.status === "triggered" || rows.some((r) => r.indoor));
  const status = !filter
    ? null
    : anyIndoor
      ? t("triggeredAreas", { t: limit })
      : weather.status === "unverified"
        ? t("unverified")
        : null;
  if (!rows.length && !status) return null;
  return (
    <section
      className={`${ui.card} ${s.weather}`}
      aria-labelledby="weather-title"
      data-status={anyIndoor ? "triggered" : filter && weather.status === "unverified" ? "unverified" : "ok"}
    >
      <h2 className={s.weatherTitle} id="weather-title">
        {t("routeTitle")}
      </h2>
      {status && <p className={s.weatherStatus}>{status}</p>}
      {rows.length > 0 && (
        <ul className={s.meters}>
          {rows.map((r) => (
            <li key={r.key} className={s.meterRow}>
              <WeatherArt group={r.group} />
              <span className={s.meterText}>
                <span className={s.meterName}>
                  {r.name}
                  {r.roles.map((role) => (
                    <span key={role} className={s.role}>
                      {t(`roles.${role}`)}
                    </span>
                  ))}
                  {r.indoor && <span className={s.indoorOnly}>{t("indoorOnly")}</span>}
                </span>
                {r.summary && <span className={s.summary}>{r.summary}</span>}
              </span>
              <span className={s.meterValue}>{r.percent === null ? t("noData") : `${r.percent}%`}</span>
              <span className={s.track} aria-hidden="true">
                {r.percent !== null && <span className={s.fill} data-high={r.percent >= limit || undefined} style={{ width: `${r.percent}%` }} />}
              </span>
            </li>
          ))}
        </ul>
      )}
      {tips.length > 0 && (
        <div className={s.tips}>
          <h3 className={s.tipsTitle}>{t("tipsTitle")}</h3>
          <ul className={s.tipList}>
            {tips.map((tip) => (
              <li key={tip.code}>
                <TipIcon code={tip.code} />
                <span>{tipText(tip)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function LodgingList({ lodging }: { lodging: Schemas["LodgingOut"] }) {
  const t = useTranslations();
  const facility = (f: string) => (t.has(`facilities.${f}`) ? t(`facilities.${f}`) : f);
  return (
    <section className={`${ui.card} ${s.lodgingCard}`} aria-labelledby="lodging-title">
      <h2 className={s.lodgingTitle} id="lodging-title">
        {t("lodging.title")}
      </h2>
      {lodging.items.length === 0 ? (
        <p className={s.small}>{lodging.note ?? t("lodging.empty")}</p>
      ) : (
        <>
          <p className={s.small}>{t("lodging.hint")}</p>
          <ul className={s.lodging} tabIndex={0} aria-labelledby="lodging-title">
            {lodging.items.map((h) => (
              <li key={h.place_id}>
                <div className={s.lodgingHead}>
                  <strong>{h.name}</strong>
                  <span className={s.small}>{t("candidates.distance", { km: (h.distance_m / 1000).toFixed(1) })}</span>
                </div>
                <p className={h.family_facilities.length ? s.lodgingFacilities : s.small}>
                  {h.family_facilities.length ? h.family_facilities.map(facility).join("、") : t("lodging.unknown")}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
