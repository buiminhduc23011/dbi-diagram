import axios from "axios";
export type User = {
  id: string;
  username?: string;
  displayName: string;
  email?: string;
  avatarUrl?: string;
  role: string;
  status: string;
};
export let user: User;
export function identify(value: User) {
  user = value;
}
export const prefix = () => "flow." + user.id + ".";
export const http = axios.create({
  baseURL: "/api",
  headers: { "X-Requested-With": "XMLHttpRequest" },
});
export function protect(client: typeof http) {
  client.interceptors.request.use((c) => {
    if (user) c.headers.set("X-Workspace-User", user.id);
    return c;
  });
  client.interceptors.response.use(
    (r) => r,
    (e) => {
      if (user && e.response?.status === 401)
        location.replace("/login?error=session_expired");
      return Promise.reject(e);
    },
  );
}
protect(http);
export async function logout() {
  await http.post("/auth/logout");
  location.replace("/login");
}
export const editor = (id: string) => "/?diagram=" + encodeURIComponent(id);
