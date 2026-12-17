export function apiBaseUrl(
  raw: string | undefined,
  prod: boolean,
): string {
  const value =
    raw?.trim() || (prod ? "" : "http://localhost:4000");

  if (
    !/^https?:\/\/[^/]/i.test(value) ||
    /[\s\\?#]/.test(value)
  ) {
    return "";
  }

  try {
    const url = new URL(value);
    const host = url.hostname.replace(/\.$/, "");

    if (
      url.username ||
      url.password ||
      host.includes("*")
    ) {
      return "";
    }

    if (
      prod &&
      (
        url.protocol !== "https:" ||
        /(^|\.)localhost$|^127\.|^0\.0\.0\.0$|^\[::1?\]$/.test(host)
      )
    ) {
      return "";
    }

    if (!/^\/(api(\/v1)?\/?)?$/.test(url.pathname)) {
      return "";
    }

    return url.origin + "/api/v1";
  } catch {
    return "";
  }
}
