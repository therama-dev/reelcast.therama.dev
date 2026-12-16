import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DigestSignup } from "@/components/digest/DigestSignup";

const accepted = () =>
  new Response(JSON.stringify({ ok: true }), {
    status: 202,
    headers: { "Content-Type": "application/json" },
  });

function sentBody(mock: ReturnType<typeof vi.spyOn>, call = 0) {
  const init = mock.mock.calls[call]?.[1] as RequestInit | undefined;
  return JSON.parse(String(init?.body)) as Record<string, unknown>;
}

describe("DigestSignup", () => {
  afterEach(() => vi.restoreAllMocks());

  it("renders a labelled card with weekly picked by default", () => {
    render(<DigestSignup />);
    const card = screen.getByRole("region", { name: "Get the Reelcast digest" });
    expect(within(card).getByRole("checkbox", { name: /Weekly/ })).toBeChecked();
    expect(within(card).getByRole("checkbox", { name: /Daily/ })).not.toBeChecked();
    expect(within(card).getByText(/One click to unsubscribe/)).toBeInTheDocument();
  });

  it("sends the chosen cadences in order and swaps the form for the inbox message", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => accepted());
    render(<DigestSignup />);
    fireEvent.click(screen.getByRole("checkbox", { name: /Monthly/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Daily/ }));
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: " fan@example.com " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Subscribe" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/fan@example\.com/);
    expect(screen.queryByLabelText("Email address")).not.toBeInTheDocument();
    expect(sentBody(fetchMock)).toEqual({
      email: "fan@example.com",
      frequencies: ["daily", "weekly", "monthly"],
    });
    fireEvent.click(screen.getByRole("button", { name: "Resend email" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/Sent again/));
    expect(sentBody(fetchMock, 1)).toEqual(sentBody(fetchMock, 0));
  });

  it("needs at least one cadence", () => {
    render(<DigestSignup />);
    fireEvent.click(screen.getByRole("checkbox", { name: /Weekly/ }));
    expect(screen.getByText("Pick at least one.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Subscribe" })).toBeDisabled();
  });

  it("keeps the form and shows the error when signup fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: "Please provide a valid email address." }), {
        status: 400,
      }),
    );
    render(<DigestSignup variant="banner" title="Never miss a release" />);
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "x@y.co" } });
    fireEvent.click(screen.getByRole("button", { name: "Subscribe" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/valid email/);
    expect(screen.getByRole("region", { name: "Never miss a release" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toBeInTheDocument();
  });

  it("works as several independent instances on one page", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => accepted());
    render(
      <>
        <DigestSignup title="First" />
        <DigestSignup title="Second" />
      </>,
    );
    const first = screen.getByRole("region", { name: "First" });
    const second = screen.getByRole("region", { name: "Second" });
    fireEvent.change(within(first).getByLabelText("Email address"), {
      target: { value: "a@example.com" },
    });
    fireEvent.click(within(first).getByRole("button", { name: "Subscribe" }));
    expect(await within(first).findByRole("status")).toBeInTheDocument();
    expect(within(second).getByLabelText("Email address")).toBeInTheDocument();
  });

  it("inline sends its fixed cadence without a picker", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => accepted());
    render(<DigestSignup variant="inline" defaultFrequencies={["weekly"]} />);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "b@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Subscribe" }));
    await screen.findByRole("status");
    expect(sentBody(fetchMock)).toEqual({ email: "b@example.com", frequencies: ["weekly"] });
  });
});
