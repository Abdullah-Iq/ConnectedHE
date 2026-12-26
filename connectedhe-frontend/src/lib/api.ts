const API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem("connectedhe_token") : null;
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new Error(`Cannot reach ConnectedHE API at ${API}. Check that the backend is running on port 4000 and that its CORS settings allow this website.`);
  }

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json() : { message: await response.text() };
  if (!response.ok) throw new Error(data.message || `Request failed (${response.status})`);
  return data as T;
}

export function signOut() {
  localStorage.removeItem("connectedhe_token");
  window.location.href = "/login";
}
