import { getObservabilityCompatibilityIssue } from "@kubojs/types";

import { DEFAULT_CONFIG } from "../constants";
import type { Backend, Frontend, Observability } from "../types";
import { UserCancelledError } from "../utils/errors";
import { isCancel, navigableMultiselect } from "./navigable";

type ObservabilityProvider = Observability[number];

const options: { value: ObservabilityProvider; label: string; hint: string }[] = [
  {
    value: "himetrica",
    label: "Himetrica",
    hint: "Product analytics, errors, and Web Vitals for web apps",
  },
  {
    value: "sentry",
    label: "Sentry",
    hint: "Error monitoring for web apps and APIs",
  },
];

export async function getObservabilityChoice(
  observability?: Observability,
  previousValue?: Observability,
  frontends?: Frontend[],
  backend?: Backend,
) {
  if (observability !== undefined) return observability;

  const compatibleOptions = options.filter(
    ({ value }) =>
      getObservabilityCompatibilityIssue({ provider: value, backend, frontends }) === null,
  );

  // A prompt without options crashes.
  if (compatibleOptions.length === 0) return [];

  const response = await navigableMultiselect<ObservabilityProvider>({
    message: "Select observability providers",
    options: compatibleOptions,
    required: false,
    initialValues: (previousValue ?? DEFAULT_CONFIG.observability).filter((provider) =>
      compatibleOptions.some(({ value }) => value === provider),
    ),
  });

  if (isCancel(response)) throw new UserCancelledError({ message: "Operation cancelled" });
  return response;
}
