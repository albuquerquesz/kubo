import type { ProjectConfig } from "@kubojs/types";

import type { VirtualFileSystem } from "../core/virtual-fs";
import { appDir, pkgDir } from "../layout-paths";
import { type TemplateData, processTemplatesFromPrefix } from "./utils";

const webTemplateDeployments: readonly ProjectConfig["webDeploy"][] = ["docker", "guaracloud"];
const serverTemplateDeployments: readonly ProjectConfig["serverDeploy"][] = [
  "docker",
  "guaracloud",
];

export async function processDeployTemplates(
  vfs: VirtualFileSystem,
  templates: TemplateData,
  config: ProjectConfig,
): Promise<void> {
  const isBackendSelf = config.backend === "self";

  if (config.webDeploy === "cloudflare" || config.serverDeploy === "cloudflare") {
    processTemplatesFromPrefix(vfs, templates, "packages/infra", pkgDir(config, "infra"), config);
  }

  if (config.webDeploy === "docker" || config.serverDeploy === "docker") {
    processTemplatesFromPrefix(vfs, templates, "deploy/docker/compose", "", config);
  }

  if (config.webDeploy === "vercel" || config.serverDeploy === "vercel") {
    processTemplatesFromPrefix(vfs, templates, "deploy/vercel", "", config);
  }

  if (webTemplateDeployments.includes(config.webDeploy)) {
    const templateMap: Record<string, string> = {
      "tanstack-router": "react/tanstack-router",
      "tanstack-start": "react/tanstack-start",
      "react-router": "react/react-router",
      solid: "solid",
      next: "react/next",
      nuxt: "nuxt",
      svelte: "svelte",
      astro: "astro",
    };

    for (const f of config.frontend) {
      if (templateMap[f]) {
        const webTemplateRoot =
          config.webDeploy === "guaracloud"
            ? "deploy/docker/web"
            : `deploy/${config.webDeploy}/web`;
        processTemplatesFromPrefix(
          vfs,
          templates,
          `${webTemplateRoot}/${templateMap[f]}`,
          appDir(config, "web"),
          config,
        );
      }
    }
  }

  if (serverTemplateDeployments.includes(config.serverDeploy) && !isBackendSelf) {
    const serverTemplateRoot =
      config.serverDeploy === "guaracloud"
        ? "deploy/docker/server"
        : `deploy/${config.serverDeploy}/server`;
    processTemplatesFromPrefix(
      vfs,
      templates,
      serverTemplateRoot,
      appDir(config, "server"),
      config,
    );
  }
}
