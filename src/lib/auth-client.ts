"use client";

import { createAuthClient } from "better-auth/react";

// Use the current origin so the app works on localhost, preview hosts and
// production custom domains without rebuilding public env vars.
export const authClient = createAuthClient();

export const { signIn, signUp, signOut, useSession } = authClient;
