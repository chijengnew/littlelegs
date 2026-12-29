import type { Instrumentation } from "next";
import { scrubEvent, sentryDsn, sentryOptions } from "@/lib/errorReporting";

export async function register() {
  if (!sentryDsn || process.env.NEXT_RUNTIME !== "nodejs") return;
  const { init } = await import("@sentry/nextjs");
  const { dsn, environment, maxBreadcrumbs, sendClientReports, dataCollection } = sentryOptions(sentryDsn);
  init({ dsn, environment, maxBreadcrumbs, sendClientReports, dataCollection, serverName: "littlelegs-web", beforeSend: scrubEvent });
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!sentryDsn || process.env.NEXT_RUNTIME !== "nodejs") return;
  const { captureRequestError, flush } = await import("@sentry/nextjs");
  captureRequestError(...args);
  await flush(2000);
};
