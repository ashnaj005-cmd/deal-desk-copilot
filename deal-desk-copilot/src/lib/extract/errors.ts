/** An error whose message is safe and useful to show the seller, with the HTTP status to use. */
export class UserFacingError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "UserFacingError";
  }
}
