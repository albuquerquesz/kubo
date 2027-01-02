import { getPublicEnvKey, hasWebFrontend, type ProjectConfig } from "@kubojs/types";

import { appFile, scopedName } from "../layout-paths";

type IntegrationSetup = {
  readonly enabled: (config: ProjectConfig) => boolean;
  readonly render: (config: ProjectConfig) => string;
};

type IntegrationFeature = {
  readonly enabled: (
    observability: ProjectConfig["observability"],
    communication: ProjectConfig["communication"],
  ) => boolean;
  readonly content: string;
};

const generateHimetricaSetup = (config: ProjectConfig): string => {
  const key = getPublicEnvKey(config.frontend, "HIMETRICA_API_KEY");
  // Nuxt reads the key when the container starts; the other builds bake it into the bundle.
  const isBuildArg = config.webDeploy === "docker" && !config.frontend.includes("nuxt");
  const dockerNote = isBuildArg
    ? " For Docker Compose, set it in the root `.env` instead and rebuild the image."
    : "";

  return `
## Himetrica Setup

This project includes the [Himetrica TypeScript tracker](https://www.himetrica.com/docs/web).

1. Create a Himetrica project and copy its public tracker key (\`hm_pk_...\`).
2. Set it as \`${key}\` in \`${appFile(config, "web", ".env")}\`. Without it, the app works normally and nothing is sent.${dockerNote}
3. Page views, uncaught errors, and Web Vitals are collected automatically when the key is configured. The tracker turns itself off on \`localhost\`, so check it on a deployed URL.
4. Add product events with the SDK's \`track\` method; do not send secrets, source code, or raw user input.

The generated integration is browser-only. Keep Himetrica secret keys out of client projects and use the Himetrica Server API from a server-only module for trusted backend events.
`;
};

const generateMillionSendSetup = (config: ProjectConfig): string => {
  const envPath =
    config.backend === "convex"
      ? "packages/backend/.env.local"
      : config.backend === "self"
        ? "apps/web/.env"
        : "apps/server/.env";
  const convexNote =
    config.backend === "convex"
      ? "For hosted Convex, configure these values in the Convex deployment environment (for example with `bunx convex env set MILLIONSEND_API_KEY <key>`). Import the package only from backend Actions; no web env loader is used."
      : "";

  return `
## MillionSend Setup

This project includes the official [MillionSend TypeScript SDK](https://github.com/MillionSend/millionsend-node) through \`packages/millionsend\`.

1. Set \`MILLIONSEND_API_KEY\` (\`ms_...\`) in \`${envPath}\` **before importing the client**. The SDK creates the client once and throws if the key is missing.
2. Replace \`MILLIONSEND_FROM_EMAIL\` with a verified domain sender. The generated \`noreply@example.com\` address is a placeholder.
3. Cloud uses \`https://api.millionsend.com\`. For self-hosting, set \`MILLIONSEND_BASE_URL\` to your API origin. Loopback HTTP is allowed; other plain HTTP origins require explicitly changing the client's SDK options to \`allowInsecureHttp: true\`. HTTPS is recommended.

${convexNote}

\`\`\`ts
import { millionsend, sendEmail } from "${scopedName(config, "millionsend")}";

await sendEmail({
  to: "user@example.com",
  subject: "Hello",
  html: "<strong>It works!</strong>",
  idempotencyKey: "welcome/user-123",
});

// The complete SDK is available, including received mail and inboxes.
const { data, error } = await millionsend.emails.receiving.list({ inboxId: "your-inbox-id" });
\`\`\`

Reuse an idempotency key for retries of the same send. The helper returns the sent data and throws on SDK errors; the raw client returns \`{ data, error }\`.
`;
};

const generateResendSetup = (): string => `
## Resend Setup

This project includes a \`packages/email\` helper powered by [Resend](https://resend.com).

Keys are **optional for local first run** — the app starts without them. \`sendEmail\` throws only when you call it without \`RESEND_API_KEY\`.

1. Create an API key at [resend.com/api-keys](https://resend.com/api-keys).
2. Set \`RESEND_API_KEY\` (and optionally \`RESEND_FROM_EMAIL\`) in the server \`.env\`.
3. For production, verify a domain and replace the default test From address (\`onboarding@resend.dev\`).

\`\`\`ts
import { sendEmail } from "@your-project/email";

await sendEmail({
  to: "user@example.com",
  subject: "Hello",
  html: "<strong>It works!</strong>",
});
\`\`\`

See the [Node.js guide](https://resend.com/docs/send-with-nodejs).
`;

const generateNotifiqueSetup = (): string => `
## Notifique Setup

This project includes a \`packages/notifique\` REST client for [Notifique](https://notifique.dev) (WhatsApp, SMS, email, and more).

\`NOTIFIQUE_API_KEY\` is **required** by the Zod schema in \`packages/env\` (typed \`env.NOTIFIQUE_*\`). \`NOTIFIQUE_FROM_EMAIL\` has a default. Set \`SKIP_ENV_VALIDATION=1\` only if you need to boot before filling secrets.

1. Create an API key in the [Developer panel](https://docs.notifique.dev/guides/api-key/index) (\`sk_live_…\` or sandbox \`sk_test_…\`).
2. Grant the scopes you need (e.g. \`sms:send\`, \`whatsapp:send\`, \`email:send\`).
3. Set \`NOTIFIQUE_API_KEY\` in the server \`.env\`. Optionally set \`NOTIFIQUE_WHATSAPP_INSTANCE_ID\` and a verified \`NOTIFIQUE_FROM_EMAIL\`.
4. Auth is **Bearer only** — do not send \`x-workspace-id\`.

\`\`\`ts
import { sendSms, sendWhatsAppText, sendEmail } from "@your-project/notifique";

await sendSms({
  to: "5511999999999",
  message: "Seu código é 123456",
  idempotencyKey: "otp/user-123",
});

await sendWhatsAppText({
  instanceId: "INSTANCE_ID",
  to: "5511999999999",
  message: "Olá!",
});

await sendEmail({
  to: "cliente@example.com",
  subject: "Pedido confirmado",
  html: "<p>Obrigado!</p>",
});
\`\`\`

Agent skill / API map:

- https://docs.notifique.dev/skill.md
- https://docs.notifique.dev/llms.txt
`;

const generateAraraSetup = (config: ProjectConfig): string => {
  const keyStep =
    config.backend === "convex"
      ? "From `packages/backend`, run `npx convex env set ARARA_API_KEY your_arara_api_key`. Convex functions do not read `.env.local`."
      : "Set `ARARA_API_KEY` in the server .env.";
  const importPath = scopedName(config, "arara");
  return `
## AraraHQ Setup

This project includes the official [AraraHQ Node SDK](https://docs.ararahq.com/sdks/node) for WhatsApp messaging.

1. Create an AraraHQ API key.
2. ${keyStep}
3. Use the SDK only from server code. AraraHQ is not generated for browser code or Edge/Workers runtimes.
4. With Convex, call the generated \`api.arara.execute\` Node Action.

\`\`\`ts
import { getArara } from "${importPath}";

const arara = getArara();

await arara.messages.send({
  receiver: "whatsapp:+5511999999999",
  body: "Olá!",
});

await arara.api.get("/v1/messages/ara_msg_xxx");
await arara.templates.list();
\`\`\`

See the [official SDK docs](https://docs.ararahq.com/sdks/node).
`;
};

const INTEGRATION_SETUPS: readonly IntegrationSetup[] = [
  {
    enabled: (config) =>
      config.observability.includes("himetrica") && hasWebFrontend(config.frontend),
    render: generateHimetricaSetup,
  },
  {
    enabled: (config) => config.communication.includes("millionsend"),
    render: generateMillionSendSetup,
  },
  {
    enabled: (config) => config.communication.includes("resend"),
    render: () => generateResendSetup(),
  },
  {
    enabled: (config) => config.communication.includes("notifique"),
    render: () => generateNotifiqueSetup(),
  },
  {
    enabled: (config) => config.communication.includes("arara"),
    render: generateAraraSetup,
  },
];

const INTEGRATION_FEATURES: readonly IntegrationFeature[] = [
  {
    enabled: (observability) => observability.includes("himetrica"),
    content: "- **Himetrica** - Browser analytics, error tracking, and Web Vitals",
  },
  {
    enabled: (_observability, communication) => communication.includes("millionsend"),
    content: "- **MillionSend** - Cloud or self-hosted email via packages/millionsend",
  },
  {
    enabled: (_observability, communication) => communication.includes("resend"),
    content: "- **Resend** - Transactional email via packages/email",
  },
  {
    enabled: (_observability, communication) => communication.includes("notifique"),
    content:
      "- **Notifique** - Omnichannel messaging (SMS, WhatsApp, email) via packages/notifique",
  },
  {
    enabled: (_observability, communication) => communication.includes("arara"),
    content: "- **AraraHQ** - WhatsApp messaging through the official Node SDK",
  },
];

export function generateIntegrationSetups(config: ProjectConfig): string {
  return INTEGRATION_SETUPS.filter((setup) => setup.enabled(config))
    .map((setup) => setup.render(config))
    .join("\n");
}

export function getIntegrationFeatures(
  observability: ProjectConfig["observability"],
  communication: ProjectConfig["communication"],
): string[] {
  return INTEGRATION_FEATURES.filter((feature) =>
    feature.enabled(observability, communication),
  ).map((feature) => feature.content);
}
