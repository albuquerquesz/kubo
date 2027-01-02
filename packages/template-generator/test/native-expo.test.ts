import { describe, expect, it } from "bun:test";

import type { API, Auth, Examples, Frontend, ProjectConfig } from "@kubojs/types";

import { generate } from "../src/generator";
import { EMBEDDED_TEMPLATES } from "../src/templates.generated";
import type { VirtualDirectory } from "../src/types";

const nativeFrontends: Frontend[] = ["native-bare", "native-uniwind", "native-unistyles"];

function collectFiles(directory: VirtualDirectory, parent = ""): Map<string, string> {
  return new Map(
    directory.children.flatMap((child): Array<[string, string]> => {
      const path = `${parent}${child.name}`;
      if (child.type === "file") return [[path, child.content]];
      return [...collectFiles(child, `${path}/`)];
    }),
  );
}

async function generateNative(
  frontend: Frontend,
  options: { api?: API; auth?: Auth; examples?: Examples[] } = {},
) {
  const config: ProjectConfig = {
    projectName: "native-app",
    projectDir: "/virtual/native-app",
    relativePath: "native-app",
    frontend: [frontend],
    backend: "hono",
    runtime: "bun",
    database: "sqlite",
    orm: "drizzle",
    auth: options.auth ?? "none",
    payments: [],
    observability: [],
    communication: [],
    addons: [],
    examples: options.examples ?? [],
    testing: [],
    dbSetup: "none",
    api: options.api ?? "trpc",
    packageManager: "bun",
    install: false,
    git: false,
    webDeploy: "none",
    serverDeploy: "none",
  };
  const result = await generate({ config, templates: EMBEDDED_TEMPLATES });
  if (result.isErr()) throw result.error;

  const files = collectFiles(result.value.root);
  return (path: string) => files.get(path) ?? "";
}

describe("native templates on Expo SDK 58", () => {
  it.each(nativeFrontends)("pins the SDK 58 runtime for %s", async (frontend) => {
    const read = await generateNative(frontend);
    const { dependencies } = JSON.parse(read("apps/native/package.json"));

    expect(dependencies).toMatchObject({
      expo: expect.stringMatching(/^~58\./),
      "expo-router": expect.stringMatching(/^~58\./),
      react: "19.3.0",
      "react-dom": "19.3.0",
      "react-native": "0.88.2",
      "react-native-reanimated": "4.7.1",
      "react-native-worklets": "0.13.3",
    });
    // Expo Router 58 switches to server rendering when the output is not set.
    expect(JSON.parse(read("apps/native/app.json")).expo.web.output).toMatch(/^(single|static)$/);
  });

  // Without this, icons hydrate with a loaded font over server HTML rendered without one.
  it.each(["native-bare", "native-unistyles"] satisfies Frontend[])(
    "registers the icon fonts in the root layout of %s",
    async (frontend) => {
      const read = await generateNative(frontend);

      expect(read("apps/native/app/_layout.tsx")).toContain(
        "useFonts({ ...FontAwesome.font, ...Ionicons.font, ...MaterialIcons.font });",
      );
    },
  );

  it("renders the document nodes that carry the web bundle in the Unistyles root HTML", async () => {
    const read = await generateNative("native-unistyles");
    const html = read("apps/native/app/+html.tsx");

    expect(html).toContain("{headNodes}");
    expect(html).toMatch(/\{children\}\s+\{bodyNodes\}/);
  });

  it("sets Unistyles up through Metro instead of the deprecated Babel plugin", async () => {
    const read = await generateNative("native-unistyles");

    expect(read("apps/native/metro.config.js")).toContain(
      "module.exports = withUnistylesConfig(config);",
    );
    expect(read("apps/native/babel.config.js")).toBe("");
  });

  it("references each public variable directly so production bundles inline it", async () => {
    const read = await generateNative("native-bare", { auth: "clerk" });
    const env = read("packages/env/src/native.ts");

    expect(env).toContain("EXPO_PUBLIC_SERVER_URL: process.env.EXPO_PUBLIC_SERVER_URL,");
    expect(env).toContain(
      "EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY,",
    );
    expect(env).not.toContain("runtimeEnv: process.env,");
  });

  it("uses a @clerk/expo major that accepts SDK 58", async () => {
    const read = await generateNative("native-bare", { auth: "clerk" });

    expect(JSON.parse(read("apps/native/package.json")).dependencies["@clerk/expo"]).toBe(
      "^4.13.0",
    );
  });

  it.each(nativeFrontends)("uses instance types for refs in %s", async (frontend) => {
    const read = await generateNative(frontend, { auth: "better-auth", examples: ["ai"] });

    expect(read("apps/native/app/(drawer)/ai.tsx")).toContain("useRef<ScrollViewInstance>(null)");
    expect(read("apps/native/components/sign-in.tsx")).not.toContain("useRef<TextInput>");
  });

  it.each(["sign-in", "sign-up"])(
    "colors the %s button text from the Unistyles theme",
    async (form) => {
      const read = await generateNative("native-unistyles", { auth: "better-auth" });

      expect(read(`apps/native/components/${form}.tsx`)).toMatch(
        /buttonText: \{\s+color: theme\.colors\.primaryForeground,/,
      );
    },
  );

  it.each(nativeFrontends)(
    "sets the router anchor of %s with the SDK 58 name",
    async (frontend) => {
      const read = await generateNative(frontend);
      const layout = read("apps/native/app/_layout.tsx");

      expect(layout).toContain('anchor: "(drawer)"');
      expect(layout).not.toContain("initialRouteName");
    },
  );

  it.each(nativeFrontends)("declares what it uses with Orval on %s", async (frontend) => {
    for (const auth of ["none", "clerk", "better-auth"] as const) {
      const read = await generateNative(frontend, { api: "orval", auth });

      expect(read("apps/native/app/_layout.tsx")).toContain(
        "const queryClient = new QueryClient();",
      );
      // There is no generated client for the app yet, so the screen cannot ask the API anything.
      expect(read("apps/native/app/(drawer)/index.tsx")).not.toMatch(/healthCheck|isConnected/);
    }
  });
});
