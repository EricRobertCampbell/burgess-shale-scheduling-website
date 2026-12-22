export async function upload<T>(path: string, file: File): Promise<T> {
  const body = new FormData();
  body.set("file", file);
  const response = await fetch(path, {
    method: "POST",
    credentials: "include",
    body,
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error ?? "Request failed");
  }
  return data;
}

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
