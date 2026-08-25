import { NextResponse } from "next/server";

type SuccessResponse<T extends Record<string, unknown>> = {
  success: true;
  message: string;
} & T;

type ErrorResponse = {
  success: false;
  message: string;
  error?: string;
};

export function jsonSuccess<T extends Record<string, unknown>>(
  data: T,
  message = "Success",
  status = 200
) {
  return NextResponse.json(
    { success: true, message, ...data } as SuccessResponse<T>,
    { status }
  );
}

export function jsonError(
  message: string,
  status = 500,
  extra: Record<string, unknown> = {}
) {
  const body: ErrorResponse = { success: false, message };

  const errorValue =
    typeof extra.error === "string"
      ? extra.error
      : extra.error instanceof Error
      ? extra.error.message
      : undefined;

  if (errorValue) {
    body.error = errorValue;
  }

  return NextResponse.json(body, { status });
}

export function jsonBadRequest(message: string, error?: string) {
  return jsonError(message, 400, error ? { error } : {});
}

export function jsonNotFound(message: string, error?: string) {
  return jsonError(message, 404, error ? { error } : {});
}

export function jsonUnauthorized(message: string, error?: string) {
  return jsonError(message, 401, error ? { error } : {});
}
