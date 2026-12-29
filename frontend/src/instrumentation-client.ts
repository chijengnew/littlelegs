import { sentryDsn, sentryOptions } from "@/lib/errorReporting";

const dsn = sentryDsn;

if (dsn) {
  import("@sentry/nextjs").then(({ init }) => init(sentryOptions(dsn))).catch(() => undefined);
}
