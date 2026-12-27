/** Small helpers so every API route answers with the same headers. */

export function textResponse(
  message: string,
  status: number,
  id: string,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(message, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Request-Id": id,
      ...extraHeaders,
    },
  });
}

export function csvResponse(filename: string, body: string, id: string): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Request-Id": id,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
