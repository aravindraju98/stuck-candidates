// A problem the user can fix (wrong file, missing column...). The message is plain English.
export class UserError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'UserError';
    this.code = code;
  }
}
