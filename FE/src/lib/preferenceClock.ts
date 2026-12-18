export type NotificationKey = "emailNotifications" | "pushNotifications";
type Field = NotificationKey | "theme" | "topics";

export function createPreferenceClock(session: () => number) {
  const revision = { theme: 0, topics: 0, emailNotifications: 0, pushNotifications: 0 };
  function snapshot() {
    const owner = session();
    const seen = { ...revision };
    const current = (key?: Field) =>
      owner === session() && (!key || revision[key] === seen[key]);
    return {
      current,
      pick<T extends { theme: "light" | "dark" | "system"; emailNotifications: boolean; pushNotifications: boolean }>(data: T) {
        return {
          ...(current("theme") ? { theme: data.theme } : {}),
          ...(current("emailNotifications") ? { emailNotifications: data.emailNotifications } : {}),
          ...(current("pushNotifications") ? { pushNotifications: data.pushNotifications } : {}),
        };
      },
    };
  }
  return { snapshot, start(key: Field) { revision[key]++; return snapshot(); } };
}
