const code = "```";

export const BID_EXAMPLE = `${code}Example: "3 Potatus" or "2.5 Potatus"${code}`;

// a price, whole or decimal, then an optional "dkp", then the character
const BID = /^(\d+(?:\.\d+)?)\s(?:dkp\s)?(\w+)$/;

/** Reads a winning bid like "3 Potatus", "2.5 dkp Potatus". */
export const parseBid = (message: string): { price: number; name: string } => {
  const match = BID.exec(message);
  if (!match) {
    throw new Error(`Could not parse bid.
${BID_EXAMPLE}`);
  }
  const [, unparsedPrice, name] = match;
  const price = Number(unparsedPrice);
  if (price < 1) {
    throw new Error(
      `The bid (${unparsedPrice}) must be at least 1.
${BID_EXAMPLE}`
    );
  }
  return { price, name };
};
