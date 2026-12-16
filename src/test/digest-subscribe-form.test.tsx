import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DigestSubscribeForm } from "@/components/DigestSubscribeForm";

describe("DigestSubscribeForm", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("submits email to /api/digests/signup and shows confirmation message", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          message:
            "If this email is eligible, a confirmation link has been sent. Please check your inbox.",
        }),
        { status: 202, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<DigestSubscribeForm />);

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "reader@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /subscribe/i }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(/check your inbox to confirm/i);
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      /reader@example\.com from reelcast@therama\.dev/,
    );
    expect(screen.getByRole("status")).toHaveTextContent(/Promotions or Spam/);

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/digests/signup",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ email: "reader@example.com", frequencies: ["daily"] }),
      }),
    );
  });

  it("resends the confirmation to the same address", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 202,
          headers: { "Content-Type": "application/json" },
        }),
    );
    render(<DigestSubscribeForm />);
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: " reader@example.com " },
    });
    fireEvent.click(screen.getByRole("button", { name: /subscribe/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Resend email" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/Sent again/));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      body: JSON.stringify({ email: "reader@example.com", frequencies: ["daily"] }),
    });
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
      expect(screen.getByRole("alert")).toHaveTextContent(/too many requests/i);
    });
  });
});
