// Note: This handles Middleware but is current name is now called proxy on next.js 

import NextAuth from "next-auth";
import { authConfig } from "./auth.config";


const { auth } = NextAuth(authConfig);

// add every page you want to protect here e.g ["/dashboard", "/profile", "/settings", "/posts/new"]
const protectedRoutes = ["/dashboard", "/posts"];

export default auth((req) => {
  const isLoggedIn = !!req.auth;
  const { pathname } = req.nextUrl;

  // true if the current URL starts with any route in the list
  const isProtected = protectedRoutes.some((route) =>
    pathname.startsWith(route)
  );

  if (isProtected && !isLoggedIn) {
    return Response.redirect(new URL("/auth/login", req.nextUrl));
  }
});

export const config = {
  // the middleware only runs on these URLs, so add them here too
  // Note: keep all the route on comment to avoid error on a new project and defined ur route
  matcher: [
    "/dashboard/:path*",
    "/posts/:path*",
    // "/settings/:path*",
    // "/posts/new/:path*",
  ],
};