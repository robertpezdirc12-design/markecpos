import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReceiptModal } from "../src/components/ReceiptModal";
import { getFiscalReceiptPresentation } from "../src/lib/fiscal";
import type { Order } from "../src/types";
import { makeOrder, makeSettings } from "./fixtures";

function orderWith(overrides: Partial<Order>): Order {
  return makeOrder({
    fiscalReceiptNumber: "RAC-0001",
    zoi: "ZOI-1",
    ...overrides,
  });
}

describe("getFiscalReceiptPresentation", () => {
  it("označi živo fiskaliziran račun z EOR kot končni", () => {
    expect(
      getFiscalReceiptPresentation(
        orderWith({
          fiscalStatus: "fiscalized",
          fiscalMode: "live",
          eor: "EOR-1",
        }),
      ),
    ).toBe("final");
  });

  it("označi pending_sync kot predodpis, tudi če obstaja stari EOR", () => {
    expect(
      getFiscalReceiptPresentation(
        orderWith({
          fiscalStatus: "pending_sync",
          fiscalMode: "offline_queued",
          eor: "STARI-EOR",
        }),
      ),
    ).toBe("provisional");
  });

  it("označi offline_queued kot predodpis", () => {
    expect(
      getFiscalReceiptPresentation(
        orderWith({
          fiscalStatus: "fiscalized",
          fiscalMode: "offline_queued",
          eor: "",
        }),
      ),
    ).toBe("provisional");
  });

  it("označi napako kot napako", () => {
    expect(
      getFiscalReceiptPresentation(
        orderWith({
          fiscalStatus: "failed",
          fiscalMode: "offline_queued",
          eor: "",
        }),
      ),
    ).toBe("failed");
  });

  it("označi live fiskalizacij brez EOR kot predodpis", () => {
    expect(
      getFiscalReceiptPresentation(
        orderWith({
          fiscalStatus: "fiscalized",
          fiscalMode: "live",
          eor: "",
        }),
      ),
    ).toBe("provisional");
  });

  it("označi demo predogled kot demo", () => {
    expect(
      getFiscalReceiptPresentation(
        orderWith({
          fiscalStatus: "fiscalized",
          fiscalMode: "demo",
          eor: "DEMO-EOR",
        }),
      ),
    ).toBe("demo");
  });

  it("označi nepredmetni račun kot nepredmetni", () => {
    expect(
      getFiscalReceiptPresentation(
        orderWith({
          fiscalStatus: "not_required",
          fiscalMode: "live",
          eor: "",
        }),
      ),
    ).toBe("not_required");
  });
});

describe("ReceiptModal – fiskalno stanje", () => {
  it("pri pending_sync pokaže predodpis in ne končnega računa", () => {
    render(
      <ReceiptModal
        order={orderWith({
          fiscalStatus: "pending_sync",
          fiscalMode: "offline_queued",
          eor: "",
        })}
        menuItems={[]}
        settings={makeSettings()}
        isOpen
        onClose={() => {}}
      />,
    );

    expect(
      screen.getByRole("heading", { name: /Predodpis računa/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Natisni predodpis/i }),
    ).toBeInTheDocument();
    expect(
          screen.getByText(/PREDODPIS – NI KONČNI DAVČNI RAČUN/i),
        ).toBeInTheDocument();
  });

  it("pri failed pokaže napako in predodpis", () => {
    render(
      <ReceiptModal
        order={orderWith({
          fiscalStatus: "failed",
          fiscalMode: "offline_queued",
          eor: "",
        })}
        menuItems={[]}
        settings={makeSettings()}
        isOpen
        onClose={() => {}}
      />,
    );

    expect(
      screen.getByRole("heading", { name: /Napaka pri fiskalizaciji/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Natisni predodpis/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/NAPAKI PRI FISKALIZACIJI/i)).toBeInTheDocument();
  });

  it("pri live fiscalized z EOR ponudi končni račun", () => {
    render(
      <ReceiptModal
        order={orderWith({
          fiscalStatus: "fiscalized",
          fiscalMode: "live",
          eor: "EOR-1",
        })}
        menuItems={[]}
        settings={makeSettings()}
        isOpen
        onClose={() => {}}
      />,
    );

    expect(
      screen.getByRole("heading", { name: /Predogled računa/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Natisni račun/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/PREDODPIS – NI KONČNI DAVČNI RAČUN/i),
    ).not.toBeInTheDocument();
  });

  it("pri demo predogledu pokaže opombo in ne končnega računa", () => {
    render(
      <ReceiptModal
        order={orderWith({
          fiscalStatus: "fiscalized",
          fiscalMode: "demo",
          eor: "DEMO-EOR",
        })}
        menuItems={[]}
        settings={makeSettings()}
        isOpen
        onClose={() => {}}
      />,
    );

    expect(
      screen.getByRole("heading", { name: /Demo predogled računa/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Natisni predodpis/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/DEMO PREDOGLED · NI KONČNO DAVČNO RAČUN/i),
    ).toBeInTheDocument();
  });

  it("za nepredmetni račun ponudi običajni tisk brez predodpisne opombe", () => {
    render(
      <ReceiptModal
        order={orderWith({
          fiscalStatus: "not_required",
          fiscalMode: "live",
          eor: "",
        })}
        menuItems={[]}
        settings={makeSettings()}
        isOpen
        onClose={() => {}}
      />,
    );

    expect(
      screen.getByRole("button", { name: /Natisni račun/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/PREDODPIS – NI KONČNI DAVČNI RAČUN/i),
    ).not.toBeInTheDocument();
  });
});
