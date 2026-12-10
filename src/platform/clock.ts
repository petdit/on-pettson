// The app's single source of "now". Reads Date so Playwright's page.clock controls it.
// Domain code never calls this: it takes the Date as an argument.
export function now(): Date {
  return new Date();
}
