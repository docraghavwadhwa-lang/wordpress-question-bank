/**
 * Admins land in the Control Centre. From the profile menu they can switch to the student app
 * and back; the choice is remembered on this device.
 */
const KEY = "elixir-admin-view";
export type AdminView = "control" | "app";

export function getAdminView(): AdminView {
  if (typeof localStorage === "undefined") return "control";
  try {
    return localStorage.getItem(KEY) === "app" ? "app" : "control";
  } catch {
    return "control";
  }
}

export function setAdminView(v: AdminView) {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* private mode: stays for this visit only */
  }
}
