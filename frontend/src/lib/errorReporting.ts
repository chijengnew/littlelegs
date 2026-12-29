import type { BrowserOptions, ErrorEvent } from "@sentry/nextjs";

export const sentryDsn = process.env.NEXT_PUBLIC_SENTRY_DSN || undefined;

const MASKS: [RegExp, string][] = [
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, "[token]"],
  [/\bbearer\s+\S+/gi, "[token]"],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]"],
  [/\?[^\s"'<>)]+/g, "?[query]"],
  [/-?\b\d{1,3}\.\d{4,}\b/g, "[number]"],
  [/\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, "[id]"],
];

export const maskText = (text: string) => MASKS.reduce((s, [pattern, label]) => s.replace(pattern, label), text);

const pagePath = (url: string) => maskText(url.split(/[?#]/)[0]);

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const { user, breadcrumbs, extra, request, ...rest } = event;
  void [user, breadcrumbs, extra];
  return {
    ...rest,
    ...(request?.url ? { request: { url: pagePath(request.url) } } : {}),
    ...(rest.message ? { message: maskText(rest.message) } : {}),
    ...(rest.transaction ? { transaction: pagePath(rest.transaction) } : {}),
    ...(rest.exception
      ? {
          exception: {
            values: rest.exception.values?.map((ex) => ({ ...ex, value: ex.value && maskText(ex.value) })),
          },
        }
      : {}),
  };
}

const UNUSED = new Set(["Breadcrumbs", "BrowserSession", "CultureContext"]);

export const sentryOptions = (dsn: string) =>
  ({
    dsn,
    environment: process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.NODE_ENV,
    maxBreadcrumbs: 0,
    sendClientReports: false,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
    },
    integrations: (defaults) => defaults.filter((i) => !UNUSED.has(i.name)),
    beforeSend: scrubEvent,
  }) satisfies BrowserOptions;

export async function reportError(error: unknown) {
  if (!sentryDsn) return;
  const { captureException } = await import("@sentry/nextjs");
  captureException(error);
}
