// auth.ts
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";

import bcrypt from "bcrypt";
import { prisma } from "@/lib/prisma"; 
import { authConfig } from "./auth.config";
// prisma, bcrypt, zod imports stay here

export const { handlers, auth, signIn, signOut } = NextAuth({

  ...authConfig,

  // 1. Session config
  session: {
    strategy: "jwt",
  },

  // 2. Pages config
  pages: {
    signIn: '/auth/login', 
    error: '/auth/login',  
  },

  // 3. Providers array
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },

      // authorize stays inside Credentials
      async authorize(credentials: any) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const user = await prisma.user.findUnique({
          where: {
            email: credentials.email as string,
          },
        });

        if (!user) {
          return null;
        }

        const passwordCorrect = await bcrypt.compare(
          credentials.password as string,
          user.password
        );

        if (!passwordCorrect) {
          return null;
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
        };
      },
    }),
  ],

  // 4. Callbacks to inject user.id into session
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id; 
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string; 
      }
      return session;
    },
  },

});