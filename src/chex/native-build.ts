import type { LinkBuild } from "@/chex";

export const nativeBuild = (
  link: LinkBuild | undefined,
  runtime: string | null,
  installed: string | null | undefined,
) => {
  if (link?.runtime === undefined) {
    return;
  }

  // WHY: renewing the signing profiles changes the build number without changing the runtime.
  if (
    link.runtime === runtime &&
    (installed === null || installed === undefined || String(link.version) === installed)
  ) {
    return;
  }

  return { version: link.version, runtime: link.runtime, install: link.install ?? "" };
};
