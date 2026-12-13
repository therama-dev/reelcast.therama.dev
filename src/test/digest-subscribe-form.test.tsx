import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DigestSubscribeForm } from "@/components/DigestSubscribeForm";

describe("DigestSubscribeForm", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("submits email and selected frequency to /api/digests/signup and shows confirmation message", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          message: "If this email is eligible, a confirmation link has been sent. Please check your inbox.",
        }),
        { status: 202, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<DigestSubscribeForm />);

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "reader@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/digest frequency/i), {
      target: { value: "weekly" },
    });
    fireEvent.click(screen.getByRole("button", { name: /subscribe/i }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(/confirmation link has been sent/i);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/digests/signup",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ email: "reader@example.com", frequency: "weekly" }),
      }),
    );
  });

  it("shows API error message when signup fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: "Too many requests. Please try again later." }), {
        status: 429,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(<DigestSubscribeForm />);

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "reader@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /subscribe/i }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(/too many requests/i);
    });
  });
});
