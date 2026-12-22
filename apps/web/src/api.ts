export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  const data = (await response.json().catch(() => ({}))) as T & {
    error?: string;
    warning?: { reasons: string[] };
  };
  if (!response.ok) {
    const error = new Error(data.error ?? "Request failed") as Error & {
      status: number;
      warning?: { reasons: string[] };
    };
    error.status = response.status;
    error.warning = data.warning;
    throw error;
  }
  return data;
}
