/** A request that is turned down, with a sentence the visitor can read. */
export class Refused extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}
