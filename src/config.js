// Sign-in for private repos. Empty means off: "Private too" then shows the command for your own computer.
// Fill in all three once the GitHub App exists, see "Turning on the sign-in" in the readme. None of these are secret.
export const SIGN_IN = {
  clientId: 'Iv23liQsbF6bayCenbcX', // the client ID of the GitHub App
  slug: 'commit-rewind', // the last part of github.com/apps/...
  exchange: 'https://mrvkfhuijubgtjfuimia.supabase.co/functions/v1/commit-rewind-signin', // the address where server/index.ts runs
};

// Where server/count.ts runs, for totals per day without anything about people. Empty means no counting.
export const COUNTER = 'https://mrvkfhuijubgtjfuimia.supabase.co/functions/v1/commit-rewind-count';
