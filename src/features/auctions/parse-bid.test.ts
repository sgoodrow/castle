import { parseBid } from "./parse-bid";

describe("parsing a winning bid", () => {
  it("reads a whole price", () => {
    expect(parseBid("3 Potatus")).toEqual({ price: 3, name: "Potatus" });
  });

  it("reads a decimal price", () => {
    expect(parseBid("2.5 Potatus")).toEqual({ price: 2.5, name: "Potatus" });
    expect(parseBid("10.25 Potatus")).toEqual({ price: 10.25, name: "Potatus" });
  });

  it("allows dkp between the price and the name", () => {
    expect(parseBid("2.5 dkp Potatus")).toEqual({ price: 2.5, name: "Potatus" });
  });

  it("rejects a price below 1", () => {
    expect(() => parseBid("0.5 Potatus")).toThrow("must be at least 1");
    expect(() => parseBid("0 Potatus")).toThrow("must be at least 1");
  });

  it("rejects a bid it can't read", () => {
    expect(() => parseBid("Potatus 3")).toThrow("Could not parse bid");
    expect(() => parseBid("2. Potatus")).toThrow("Could not parse bid");
    expect(() => parseBid(".5 Potatus")).toThrow("Could not parse bid");
    expect(() => parseBid("2,5 Potatus")).toThrow("Could not parse bid");
  });
});
