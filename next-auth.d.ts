// types/next-auth.d.ts
import { DefaultSession } from "next-auth";

declare module "next-auth" {
  // tells TypeScript that session.user also has an id
  interface Session {
    user: { id: string } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  // tells TypeScript that the token can hold an id
  interface JWT {
    id?: string;
  }
}
